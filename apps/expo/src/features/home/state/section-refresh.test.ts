import { afterEach, describe, expect, it, mock } from "bun:test";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ServerError } from "@apollo/client/errors";
import { observable } from "@legendapp/state";
import type { Observer } from "rxjs";
import { mockClient } from "@/graphql/client.mock";
import { mockReactNative } from "@/utils/react-native.mock";
import type { SectionId } from "../constants";

// Not send-pending.test's user: observables in memory are shared by the run
const userId = 2;
const IDS: SectionId[] = [
  "trending",
  "genres",
  "following",
  "releasing",
  "new",
  "top",
  "manhwa",
  "planning",
  "global",
];

/** Each section request, held until the test answers it. */
const open: { id: SectionId; observer: Observer<ApolloLink.Result> }[] = [];
const asked: SectionId[] = [];
const cache = new InMemoryCache();
const client = new ApolloClient({
  cache,
  link: new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        if (operation.operationName !== "HomeSections") {
          observer.next({ data: { MediaListCollection: null } });
          observer.complete();
          return;
        }
        const vars = operation.variables as Record<string, unknown>;
        const id = IDS.find((i) => vars[i] === true) as SectionId;
        asked.push(id);
        open.push({ id, observer });
      }),
  ),
});

mock.module("react-native", () => mockReactNative({}));
mock.module("@/graphql/client", () => mockClient({ cache, client }));
const session$ = observable({ token: "token", user: { id: userId } });
mock.module("@/state/session", () => ({ session$ }));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable() {
      return {};
    }
    set() {}
    deleteTable() {}
    getMetadata() {
      return {};
    }
    setMetadata() {}
    deleteMetadata() {}
  },
}));

const {
  clearSections,
  recheck,
  retry,
  retrying$,
  sectionFailedAt$,
  sectionKey,
  sendFirstWith,
  showSections,
} = await import("./section-refresh");
const { heldUntil } = await import("@/graphql/utils");
const { networkAnswered, setSystem } = await import("@/state/network");

const settle = () => Bun.sleep(5);

function answer(id: SectionId) {
  const i = open.findIndex((r) => r.id === id);
  const [{ observer }] = open.splice(i, 1);
  observer.next?.({ data: { [id]: null } });
  observer.complete?.();
}

function limit(id: SectionId) {
  const i = open.findIndex((r) => r.id === id);
  const [{ observer }] = open.splice(i, 1);
  observer.error?.(
    new ServerError("Too Many Requests", {
      response: new Response("", {
        status: 429,
        headers: { "Retry-After": "0.05" },
      }),
      bodyText: "",
    }),
  );
}

function fail(id: SectionId) {
  const i = open.findIndex((r) => r.id === id);
  const [{ observer }] = open.splice(i, 1);
  observer.error?.(new Error("Network request failed"));
}

let shown: { ids: SectionId[]; userId: number } | undefined;
function show(ids: SectionId[]) {
  shown = { ids, userId };
  showSections(shown);
}

afterEach(async () => {
  if (shown) clearSections(shown);
  for (const { id } of [...open]) answer(id);
  // Wait out any hold, so the next file's sends aren't held
  await Bun.sleep(Math.max(0, heldUntil() - Date.now()) + 10);
  asked.length = 0;
  // Uncached reads as stale, so each test starts with every section to fetch
  await cache.reset();
});

describe("section refresh", () => {
  it("asks for nothing until the queued changes are sent", async () => {
    let sent = () => {};
    sendFirstWith(() => new Promise<void>((resolve) => (sent = resolve)));
    show(["planning"]);
    await settle();
    expect(asked).toEqual([]);

    sent();
    await settle();
    expect(asked).toEqual(["planning"]);
    sendFirstWith(async () => {});
  });

  it("asks for three at a time, in the order shown, once each", async () => {
    show(["trending", "top", "manhwa", "new", "releasing"]);
    await settle();
    expect(asked).toEqual(["trending", "top", "manhwa"]);

    // Asked again mid-fetch: nothing is queued twice
    recheck();
    await settle();
    expect(asked).toEqual(["trending", "top", "manhwa"]);

    answer("top");
    await settle();
    expect(asked).toEqual(["trending", "top", "manhwa", "new"]);

    for (const id of ["trending", "manhwa", "new"] as const) answer(id);
    await settle();
    answer("releasing");
    await settle();
    expect(asked).toEqual(["trending", "top", "manhwa", "new", "releasing"]);

    // All fresh now: a recheck sends nothing
    recheck();
    await settle();
    expect(asked).toHaveLength(5);
  });

  it("stops on a 429 and asks for the rest after AniList's wait", async () => {
    show(["genres", "following", "global", "top", "new"]);
    await settle();
    expect(asked).toEqual(["genres", "following", "global"]);

    limit("genres");
    await settle();
    answer("following");
    answer("global");
    await settle();
    // Held: neither the refused one nor the queued one goes out yet
    expect(asked).toEqual(["genres", "following", "global"]);
    expect(heldUntil()).toBeGreaterThan(Date.now());
    expect(
      sectionFailedAt$[sectionKey(userId, "genres")].peek(),
    ).toBeUndefined();

    for (let i = 0; i < 100 && asked.length < 6; i++) await Bun.sleep(5);
    expect(asked.slice(3)).toEqual(["genres", "top", "new"]);
  });

  it("asks again for a failed section when the connection returns", async () => {
    show(["trending"]);
    await settle();
    fail("trending");
    await settle();
    expect(
      sectionFailedAt$[sectionKey(userId, "trending")].peek(),
    ).toBeNumber();

    // Within the minute's wait, a recheck leaves it be
    recheck();
    await settle();
    expect(asked).toEqual(["trending"]);

    setSystem(false);
    setSystem(true);
    networkAnswered();
    await settle();
    expect(asked).toEqual(["trending", "trending"]);
  });

  it("keeps a failure shown through Try again until the section loads", async () => {
    show(["top"]);
    await settle();
    fail("top");
    await settle();

    retry();
    await settle();
    // Asked again at once, the block still up and its button busy
    expect(asked).toEqual(["top", "top"]);
    expect(sectionFailedAt$[sectionKey(userId, "top")].peek()).toBeNumber();
    expect(retrying$.peek()).toBe(true);

    answer("top");
    await settle();
    expect(sectionFailedAt$[sectionKey(userId, "top")].peek()).toBeUndefined();
    expect(retrying$.peek()).toBe(false);
  });
});
