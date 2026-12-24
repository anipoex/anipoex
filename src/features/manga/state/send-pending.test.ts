import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ServerError } from "@apollo/client/errors";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";

const MEDIA_ID = 10;
const ENTRY_ID = 7;
const userId = 1;

const date = {
  __typename: "FuzzyDate" as const,
  year: null,
  month: null,
  day: null,
};
const tracking = (status: MediaListStatus) => ({
  __typename: "MediaList" as const,
  id: ENTRY_ID,
  status,
  progress: 0,
  updatedAt: null,
  createdAt: null,
  repeat: 0,
  score: 0,
  startedAt: date,
  completedAt: date,
  notes: null,
  customLists: null,
});
const base = (chapters: number | null) => ({
  __typename: "Media" as const,
  id: MEDIA_ID,
  title: {
    __typename: "MediaTitle" as const,
    userPreferred: "Example",
    english: null,
    romaji: null,
    native: null,
  },
  synonyms: [],
  coverImage: {
    __typename: "MediaCoverImage" as const,
    extraLarge: null,
    large: null,
    medium: null,
    color: null,
  },
  genres: [],
  status: null,
  chapters,
});
const detail = (status: MediaListStatus, chapters: number | null = null) => ({
  Media: {
    ...base(chapters),
    description: null,
    format: null,
    countryOfOrigin: null,
    bannerImage: null,
    weightedScore: null,
    popularity: null,
    rankings: [],
    favourites: null,
    stats: null,
    reviews: { __typename: "ReviewConnection" as const, nodes: [] },
    startDate: {
      __typename: "FuzzyDate" as const,
      year: null,
      month: null,
      day: null,
    },
    endDate: {
      __typename: "FuzzyDate" as const,
      year: null,
      month: null,
      day: null,
    },
    mediaListEntry: tracking(status),
    staff: { __typename: "StaffConnection" as const, edges: [] },
    recommendations: {
      __typename: "RecommendationConnection" as const,
      nodes: [],
    },
    relations: { __typename: "MediaConnection" as const, edges: [] },
  },
});

// What AniList answers, and what the cache showed when the save went out
let remote = detail(MediaListStatus.Planning);
let shownAtSave: unknown;
let failSave = false;
let limitSave = false;
const calls: string[] = [];
const cache = new InMemoryCache();
const client = new ApolloClient({
  cache,
  link: new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        calls.push(operation.operationName ?? "");
        if (operation.operationName === "SaveMangaTracking" && limitSave) {
          limitSave = false;
          observer.error(
            new ServerError("Too Many Requests", {
              response: new Response("", {
                status: 429,
                headers: { "Retry-After": "0.01" },
              }),
              bodyText: "",
            }),
          );
          return;
        }
        if (operation.operationName === "SaveMangaTracking" && failSave)
          observer.next({ errors: [{ message: "Invalid status" }] });
        else if (operation.operationName === "SaveMangaTracking") {
          shownAtSave = statusShown();
          const { status } = operation.variables as { status: MediaListStatus };
          observer.next({
            data: {
              SaveMediaListEntry: {
                ...tracking(status),
                media: {
                  ...base(null),
                  mediaListEntry: {
                    __typename: "MediaList",
                    id: ENTRY_ID,
                    status,
                    progress: 0,
                  },
                },
              },
            },
          });
        } else if (operation.operationName === "MangaListCounts")
          observer.next({ data: { MediaListCollection: null } });
        else observer.next({ data: remote });
        observer.complete();
      }),
  ),
});
const statusShown = () =>
  (cache.extract()[`MediaList:${ENTRY_ID}`] as { status?: string })?.status;

const appStateListeners: ((state: string) => void)[] = [];
mock.module("react-native", () =>
  mockReactNative({
    AppState: {
      addEventListener: (_: string, listener: (state: string) => void) => {
        appStateListeners.push(listener);
        return { remove: () => {} };
      },
    },
  }),
);
// Held so the launch test can queue a change before the launch send
let restoreCache = () => {};
const cacheRestored = new Promise<void>((resolve) => {
  restoreCache = resolve;
});
mock.module("@/graphql/client", () =>
  mockClient({ cache, client, cacheRestored }),
);
const session$ = observable({ token: "token", user: { id: userId } });
mock.module("@/state/session", () => ({ session$ }));
mock.module("@/utils/background-time", () => ({
  finishOffScreen: async () => {},
}));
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

const { MangaDetailDocument } = await import(
  "../graphql/manga-detail.generated"
);
const { MangaListCountsDocument } = await import(
  "../graphql/manga-list.generated"
);
const { cachedFields, fileEdited } = await import("../utils/file-entry");
const { keepEdits, pendingEntries$ } = await import("./pending-entries");
const { fetchCounts, launchSent$, sendPending } = await import(
  "./send-pending"
);
const { networkAnswered, setSystem } = await import("@/state/network");
const { settings$ } = await import("@/state/settings");
await import("./list-refresh");
// A copy: Legend changes the stored objects in place
const { mangaList, device } = structuredClone(settings$.peek());
afterAll(() => {
  settings$.mangaList.set(mangaList);
  settings$.device.listRefreshedAt.set(device.listRefreshedAt);
});

/** Queues a status the way an offline edit does: kept and shown at once. */
function queue(status: MediaListStatus) {
  keepEdits(MEDIA_ID, ENTRY_ID, { status }, cachedFields(cache, ENTRY_ID));
  fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { status });
}

beforeEach(() => {
  shownAtSave = undefined;
  failSave = false;
  calls.length = 0;
  pendingEntries$.set({});
  settings$.mangaList.refresh.onOpen.set(false);
  cache.writeQuery({
    query: MangaDetailDocument,
    variables: { id: MEDIA_ID },
    data: detail(MediaListStatus.Planning),
  });
});

// First: the launch runs once per import.
describe("at launch", () => {
  it("fetches the counts only once the queue is sent", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);
    expect(launchSent$.peek()).toBe(false);

    restoreCache();
    for (let i = 0; i < 200 && !calls.includes("MangaListCounts"); i++)
      await Bun.sleep(1);

    expect(calls).toEqual([
      "MangaDetail",
      "SaveMangaTracking",
      "MangaListCounts",
    ]);
    expect(launchSent$.peek()).toBe(true);
  });

  it("skips the counts signed out or offline", async () => {
    session$.user.set(null as never);
    fetchCounts();
    session$.user.set({ id: userId });
    setSystem(false);
    try {
      fetchCounts();
      await Bun.sleep(5);
      expect(calls).toEqual([]);
    } finally {
      setSystem(true);
      networkAnswered();
      for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
        await Bun.sleep(1);
    }
  });

  // The reconnect then refetches the active queries: the counts are among them
  // only once the hook takes them off cache-only.
  it("the counts are refetched with the active queries once off cache-only", async () => {
    const fetched: string[] = [];
    const apollo = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            fetched.push(operation.operationName ?? "");
            observer.next({ data: { MediaListCollection: null } });
            observer.complete();
          }),
      ),
    });
    const counts = apollo.watchQuery({
      query: MangaListCountsDocument,
      variables: { userId },
      fetchPolicy: "cache-only",
    });
    const watching = counts.subscribe(() => {});
    try {
      await apollo.refetchQueries({ include: "active" });
      expect(fetched).toEqual([]);
      counts.applyOptions({ fetchPolicy: "cache-and-network" });
      await apollo.refetchQueries({ include: "active" });
      expect(fetched).toEqual(["MangaListCounts"]);
    } finally {
      watching.unsubscribe();
    }
  });
});

describe("sendPending", () => {
  it("keeps the queued change on screen while its save is out", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await sendPending();

    expect(shownAtSave).toBe(MediaListStatus.Paused);
    expect(statusShown()).toBe(MediaListStatus.Paused);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("caches AniList's answer when nothing is sent", async () => {
    // Already saved elsewhere, and the manga has new chapters since
    remote = detail(MediaListStatus.Paused, 12);
    queue(MediaListStatus.Paused);

    await sendPending();

    expect(shownAtSave).toBeUndefined();
    expect(
      (cache.extract()[`Media:${MEDIA_ID}`] as { chapters?: number }).chapters,
    ).toBe(12);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("passes MangaUpdates a change AniList had already taken", async () => {
    const { accountOf } = await import("@/features/trackers/state/account");
    const { sendsOf } = await import("@/features/trackers/state/sends");
    const { trackerLinks$ } = await import(
      "@/features/trackers/state/tracker-links"
    );
    const mangaupdatesAccount$ = accountOf("mangaupdates");
    const sends$ = sendsOf("mangaupdates");
    mangaupdatesAccount$.user.set({ name: "Example" });
    trackerLinks$.set({ [MEDIA_ID]: { mangaupdates: "9" } });
    cache.writeQuery({
      query: MangaDetailDocument,
      variables: { id: MEDIA_ID },
      data: detail(MediaListStatus.Current),
    });
    queue(MediaListStatus.Paused);
    remote = detail(MediaListStatus.Paused);
    await sendPending();
    expect(calls).not.toContain("SaveMangaTracking");
    expect(sends$[MEDIA_ID].peek()?.series).toBe("9");
    mangaupdatesAccount$.user.set(undefined);
    trackerLinks$.set({});
    sends$.set({});
  });

  it("keeps a change AniList's rate limit refused and sends it after the wait", async () => {
    remote = detail(MediaListStatus.Planning);
    limitSave = true;
    queue(MediaListStatus.Paused);

    await sendPending();
    expect(pendingEntries$[MEDIA_ID].peek()).toBeDefined();
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeUndefined();

    for (let i = 0; i < 200 && pendingEntries$[MEDIA_ID].peek(); i++)
      await Bun.sleep(1);
    expect(calls.filter((call) => call === "SaveMangaTracking")).toHaveLength(
      2,
    );
    expect(pendingEntries$.peek()).toEqual({});
  });
});

describe("on reconnect", () => {
  spyOn(client, "refetchQueries").mockImplementation((() => {
    calls.push("refetch");
    return Promise.resolve([]);
  }) as never);

  async function reconnect() {
    setSystem(false);
    setSystem(true);
    networkAnswered();
    for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
      await Bun.sleep(1);
  }

  it("refetches only once the queue is sent", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await reconnect();

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
  });

  it("refetches at once with nothing queued", async () => {
    await reconnect();

    expect(calls).toEqual(["refetch"]);
  });

  it("still refetches when the send fails", async () => {
    remote = detail(MediaListStatus.Planning);
    failSave = true;
    queue(MediaListStatus.Paused);

    await reconnect();

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
  });
});

describe("on return to the app", () => {
  async function returnToApp(until: string) {
    for (const listener of appStateListeners) listener("active");
    for (let i = 0; i < 200 && !calls.includes(until); i++) await Bun.sleep(1);
  }

  it("refetches the counts only once the queue is sent", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await returnToApp("refetch");

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
  });

  it("leaves the counts to the reconnect while offline", async () => {
    queue(MediaListStatus.Paused);
    setSystem(false);
    try {
      await returnToApp("refetch");

      expect(calls).toEqual([]);
    } finally {
      setSystem(true);
      networkAnswered();
      for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
        await Bun.sleep(1);
    }
  });

  it("refreshes a stale list only once the queue is sent", async () => {
    settings$.mangaList.refresh.set({ onOpen: true, minutes: 1 });
    settings$.device.listRefreshedAt.set(0);
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await returnToApp("MangaList");

    expect(calls.filter((call) => call !== "refetch")).toEqual([
      "MangaDetail",
      "SaveMangaTracking",
      "MangaList",
    ]);
  });
});
