import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
} from "bun:test";
import { InMemoryCache } from "@apollo/client";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus, ScoreFormat } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";
import type { Listed, Tracker } from "../../tracker";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
mock.module("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success", Error: "error" },
  notificationAsync: async () => {},
  selectionAsync: async () => {},
}));
mock.module("expo-secure-store", () => ({
  getItem: () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
mock.module("react-native", () => mockReactNative({}));
mock.module("expo-router", () => ({ router: {} }));
mock.module("@/components/ui/icon", () => ({
  Icons: new Proxy({}, { get: (_, name) => String(name) }),
}));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));
const cache = new InMemoryCache();
/** What AniList answers a save with; throws when it refuses. */
let mutate = async (): Promise<{ data: unknown }> => ({ data: {} });
let query = async (): Promise<{ data: unknown }> => ({ data: {} });
mock.module("@/graphql/client", () =>
  mockClient({
    cache,
    // Coming back online also wakes send-pending, when another test loaded it.
    client: {
      mutate: () => mutate(),
      query: () => query(),
      refetchQueries: async () => [],
    },
  }),
);
const session$ = observable({
  token: "token",
  user: { id: 1, scoreFormat: ScoreFormat.Point_100 },
});
mock.module("@/state/session", () => ({ session$ }));

const { linkOf, moveLinks, setLink } = await import("../links");
const { networkAnswered, setSystem } = await import("@/state/network");
const { resetLocalCatalog, setLocalDocs, localCatalog$ } = await import(
  "@/features/local-catalog/state/local-catalog"
);
const { localCatalog } = await import("@/features/manga/utils/catalog");
const { removeTracking, saveTracking } = await import(
  "@/features/manga/utils/save-tracking"
);
const { fileDeleted } = await import("@/features/manga/utils/file-entry");
const { pendingEntries$, saving$ } = await import(
  "@/features/manga/state/pending-entries"
);
const { MangaMediaFragmentDoc, MangaTrackingFragmentDoc } = await import(
  "@/features/manga/graphql/manga-fragments.generated"
);
const { mangaupdates, PARALLEL } = await import("../../definitions");
const { trackerLinks$ } = await import("../tracker-links");
const { trackers } = await import("../../registry");
const { resetTrackerRequests, TrackerBusyError } = await import(
  "../../utils/request"
);
const { signIn, signOut } = await import("../sign-in");
const { accountOf } = await import("../account");
const { linkSeries, readSides, unlinkSeries } = await import("../link-series");
const { sendNow, sendSaves } = await import("./send");
const { fetchSeries, seriesOf } = await import("../series");
const { leaves, moveSends, queueSend, sendingOf, sendsOf, sentOf } =
  await import("../sends");
const { unsentAction, unsentError } = await import(
  "@/features/activity/utils/unsent"
);
const { differs } = await import("../../utils/row-state");
const { discardPending, retryUnsent } = await import(
  "@/features/activity/utils/actions"
);
const { pendingCount, stuckCount, unsentIds, waitingIds } = await import(
  "@/features/activity/utils/to-send"
);

const KEY = "local:7";
const ID = "mangaupdates";
const DIFFERS = differs("MangaUpdates");
const mangaupdatesAccount$ = accountOf(ID);
const [sends$, sent$] = [sendsOf(ID), sentOf(ID)];

/** MangaUpdates' side: what it holds, what it was asked, how it fails. */
let site: {
  listed?: { list_id: number; chapter: number };
  rating?: number;
  writes: string[];
  fail?: (call: string) => number | "offline" | undefined;
  /** Runs before a write is answered. */
  during?: () => void;
};
const realFetch = globalThis.fetch;
const interval = mangaupdates.minIntervalMs;

const answer = async (url: string, init: RequestInit = {}) => {
  const path = new URL(url).pathname.replace("/v1", "");
  const call = `${init.method ?? "GET"} ${path}`;
  const failure = site.fail?.(call);
  if (failure === "offline") throw new TypeError("Network request failed");
  if (failure) return new Response("", { status: failure });
  const body = init.body ? JSON.parse(String(init.body)) : undefined;
  if (call.startsWith("GET /lists/series/"))
    return site.listed
      ? Response.json({
          list_id: site.listed.list_id,
          status: { chapter: site.listed.chapter },
        })
      : new Response("", { status: 404 });
  if (init.method === "GET" || !init.method)
    return site.rating
      ? Response.json({ rating: site.rating })
      : new Response("", { status: 404 });
  site.during?.();
  site.writes.push(call);
  if (path === "/lists/series" || path === "/lists/series/update")
    site.listed = {
      list_id: body[0].list_id,
      chapter: body[0].status.chapter,
    };
  else if (path === "/lists/series/delete") site.listed = undefined;
  else if (init.method === "PUT") site.rating = body.rating;
  else if (init.method === "DELETE") site.rating = undefined;
  return new Response("{}");
};

const listed = () => site.listed;

const setEntry = (entry: Record<string, unknown> | undefined) =>
  setLocalDocs({
    catalog: {
      updatedAt: 0,
      manga: [
        {
          id: 7,
          title: { userPreferred: "Example" },
          updatedAt: 1,
          trackers: { mangaupdates: "9" },
        },
      ],
      anime: [],
    },
    progress: {
      version: 1,
      updatedAt: 0,
      manga: entry ? { "7": { updatedAt: 1, ...entry } } : {},
      anime: {},
    },
  });

const save = (progress: number, score = 80, status = MediaListStatus.Current) =>
  localCatalog.saveProgress(KEY, { mediaId: 7, status, progress, score });

beforeEach(() => {
  mangaupdates.minIntervalMs = 0;
  resetTrackerRequests();
  site = { listed: { list_id: 0, chapter: 5 }, rating: 8, writes: [] };
  globalThis.fetch = answer as unknown as typeof fetch;
  mangaupdatesAccount$.user.set({ name: "Example" });
  mangaupdatesAccount$.token.set("token-1");
  pendingEntries$.set({});
  sends$.set({});
  sent$.set({});
  setEntry({ status: "CURRENT", progress: 5, score: 80 });
});
afterEach(async () => {
  setSystem(true);
  // Coming back also needs an answer
  networkAnswered();
  site.fail = undefined;
  await sendSaves();
  globalThis.fetch = realFetch;
});
afterAll(() => {
  mangaupdates.minIntervalMs = interval;
  mangaupdatesAccount$.token.set(undefined);
  mangaupdatesAccount$.user.set(undefined);
  trackerLinks$.set({});
  sends$.set({});
  resetLocalCatalog();
});

describe("what is queued", () => {
  it("queues a linked manga's save, only while signed in", async () => {
    await save(6);
    expect(sends$[KEY].peek()).toMatchObject({ series: "9" });
    sends$.set({});
    mangaupdatesAccount$.user.set(undefined);
    await save(7);
    expect(sends$.peek()).toEqual({});
  });

  it("queues nothing for an unlinked manga", async () => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error("No docs");
    const manga = docs.catalog.manga.map((e) => ({ ...e, trackers: {} }));
    setLocalDocs({
      progress: docs.progress,
      catalog: { ...docs.catalog, manga: manga as typeof docs.catalog.manga },
    });
    await save(6);
    expect(sends$.peek()).toEqual({});
  });

  it("queues nothing for what a sync brings, nor for dates alone", async () => {
    setEntry({ status: "CURRENT", progress: 9, score: 80 });
    await localCatalog.saveProgress(KEY, {
      mediaId: 7,
      progress: 9,
      score: 80,
      startedAt: { year: 2026, month: 1, day: 1 },
    });
    expect(sends$.peek()).toEqual({});
  });

  it("still queues after the site ended the session", async () => {
    mangaupdatesAccount$.token.set(undefined);
    await save(6);
    await sendSaves();
    expect(site.writes).toEqual([]);
    mangaupdatesAccount$.token.set("token-2");
    await sendSaves();
    expect(site.listed?.chapter).toBe(6);
  });

  it("forgets everything on sign-out", async () => {
    await save(6);
    signOut(ID);
    expect(sends$.peek()).toEqual({});
  });
});

describe("while it is sent", () => {
  const sending = () => sendingOf(ID)[KEY].peek();

  it("says so only while its request is out", async () => {
    const seen: unknown[] = [];
    site.during = () => seen.push(sending());
    await save(6);
    expect(sending()).toBeUndefined();
    await sendSaves();
    expect(seen).toEqual([true]);
    expect(sending()).toBeUndefined();
  });

  it("stops when the site refuses it or can't be reached", async () => {
    for (const failure of [400, 401, "offline"] as const) {
      mangaupdatesAccount$.token.set("token-1");
      await save(failure === 400 ? 6 : 7);
      site.fail = () => failure;
      await sendSaves();
      expect(sending()).toBeUndefined();
    }
  });

  it("starts with the tap on Send now", async () => {
    const sent = sendNow(ID, KEY);
    expect(sending()).toBe(true);
    await sent;
    expect(sending()).toBeUndefined();
  });
});

describe("what is sent", () => {
  it("sends five saves as one, with the latest chapter", async () => {
    for (const chapter of [6, 7, 8, 9, 10]) await save(chapter);
    await sendSaves();
    expect(site.writes).toEqual(["POST /lists/series/update"]);
    expect(site.listed).toEqual({ list_id: 0, chapter: 10 });
    expect(sends$.peek()).toEqual({});
  });

  it("never lowers the chapter from reading, but does from a hand edit", async () => {
    site.listed = { list_id: 0, chapter: 50 };
    await save(6);
    await sendSaves();
    expect(site.listed.chapter).toBe(50);
    await save(3);
    await sendSaves();
    expect(site.listed.chapter).toBe(3);
  });

  it("lowers it on Undo", async () => {
    const before = localCatalog.saved(KEY);
    await save(6);
    await sendSaves();
    const after = localCatalog.saved(KEY);
    if (!after) throw new Error("Not saved");
    localCatalog.undo(KEY, before, after);
    await sendSaves();
    expect(site.listed?.chapter).toBe(5);
  });

  it("sends the score only when it changed, and clears it", async () => {
    await save(6, 85);
    await sendSaves();
    expect(site.rating).toBe(8.5);
    await save(6, 0);
    await sendSaves();
    expect(site.rating).toBeUndefined();
    expect(site.writes).toEqual([
      "POST /lists/series/update",
      "PUT /series/9/rating",
      "DELETE /series/9/rating",
    ]);
  });

  it("adds a missing series, and removes it with the manga", async () => {
    site.listed = undefined;
    await save(6);
    await sendSaves();
    expect(listed()).toEqual({ list_id: 0, chapter: 6 });
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(site.listed).toBeUndefined();
    expect(site.rating).toBe(8);
  });

  it("removes a deleted manga's series, and adds it back on Undo", async () => {
    const removed = localCatalog.delete(KEY);
    await sendSaves();
    expect(site.writes).toEqual(["POST /lists/series/delete"]);
    if (!removed) throw new Error("Not deleted");
    localCatalog.restore(removed);
    await sendSaves();
    expect(site.listed).toEqual({ list_id: 0, chapter: 5 });
  });

  it("holds a manga new here that MangaUpdates has with other values", async () => {
    setEntry(undefined);
    site.listed = { list_id: 2, chapter: 100 };
    await save(1);
    await sendSaves();
    expect(site.writes).toEqual([]);
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
  });

  it("only forgets an add that never went out", async () => {
    setEntry(undefined);
    site.listed = { list_id: 2, chapter: 100 };
    await save(1);
    await sendSaves();
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(site.writes).toEqual([]);
    await save(1);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
    const removed = localCatalog.delete(KEY);
    if (!removed) throw new Error("Not deleted");
    localCatalog.restore(removed);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
    expect(site.listed).toEqual({ list_id: 2, chapter: 100 });
  });

  it("doesn't take its own add for the user's data", async () => {
    setEntry(undefined);
    site.listed = undefined;
    site.during = () => {
      site.during = undefined;
      void save(2);
    };
    await save(1);
    await sendSaves();
    await sendSaves();
    expect(listed()).toEqual({ list_id: 0, chapter: 2 });
    expect(sends$.peek()).toEqual({});
  });

  it("keeps a save made while one is sent", async () => {
    await save(6);
    site.during = () => {
      site.during = undefined;
      void save(7);
    };
    await sendSaves();
    expect(sends$[KEY].peek()).toBeDefined();
    await sendSaves();
    expect(site.listed?.chapter).toBe(7);
  });
});

describe("the last send", () => {
  it("is kept once one lands, and goes with the link or the account", async () => {
    await save(6);
    expect(sent$[KEY].peek()).toBeUndefined();
    await sendSaves();
    expect(sent$[KEY].peek()).toBeGreaterThan(0);
    unlinkSeries(ID, KEY);
    expect(sent$[KEY].peek()).toBeUndefined();
    sent$[KEY].set(1);
    signOut(ID);
    expect(sent$.peek()).toEqual({});
  });

  it("moves with the manga", () => {
    sent$[KEY].set(5);
    moveSends({ from: KEY, to: "5" as never });
    expect(sent$.peek()).toEqual({ "5": 5 });
  });

  it("isn't noted for a refused save", async () => {
    site.fail = () => 400;
    await save(6);
    await sendSaves();
    expect(sent$[KEY].peek()).toBeUndefined();
  });
});

describe("Send now", () => {
  it("sends what changed elsewhere, the score too", async () => {
    setEntry({ status: "CURRENT", progress: 9, score: 90 });
    await sendNow(ID, KEY);
    expect(listed()).toEqual({ list_id: 0, chapter: 9 });
    expect(site.rating).toBe(9);
  });

  it("leaves a rating alone when there is no score here", async () => {
    setEntry({ status: "CURRENT", progress: 9, score: 0 });
    await sendNow(ID, KEY);
    expect(site.rating).toBe(8);
  });

  it("retries a removal as a removal", async () => {
    site.fail = () => 400;
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBeTruthy();
    site.fail = undefined;
    await sendNow(ID, KEY);
    expect(listed()).toBeUndefined();
  });
});

describe("Activity's rows", () => {
  const refuse = async () => {
    site.fail = () => 400;
    await save(6);
    await sendSaves();
    site.fail = undefined;
  };

  it("lists a save for MangaUpdates beside AniList's, waiting or not sent", async () => {
    pendingEntries$["5"].set({ progress: 3, at: 1 });
    await save(6);
    expect(waitingIds()).toBe(`5,mangaupdates/${KEY}`);
    expect(pendingCount()).toBe(2);
    // A save on its way isn't news for a badge.
    expect(stuckCount()).toBe(1);
    saving$["5"].set(true);
    expect(waitingIds()).toBe(`mangaupdates/${KEY}`);
    expect(stuckCount()).toBe(0);
    // A sign-out would still lose it.
    expect(pendingCount()).toBe(2);
    saving$.set({});
    pendingEntries$.set({});
    await refuse();
    expect(waitingIds()).toBe("");
    expect(unsentIds()).toBe(`mangaupdates/${KEY}`);
    expect(stuckCount()).toBe(1);
  });

  it("counts one as not sent while signed out by the site", async () => {
    await save(6);
    mangaupdatesAccount$.token.set(undefined);
    expect(unsentIds()).toBe(`mangaupdates/${KEY}`);
  });

  it("discards and retries one site only", async () => {
    trackerLinks$["5"].mangaupdates.set("9");
    sends$["5"].set({ at: 1, series: "9", error: "no" });
    pendingEntries$["5"].set({ progress: 3, at: 1, error: "no" });
    discardPending("mangaupdates/5");
    expect(sends$["5"].peek()).toBeUndefined();
    expect(pendingEntries$["5"].peek()?.error).toBe("no");

    sends$["5"].set({ at: 1, series: "9", error: "no" });
    discardPending("5");
    expect(pendingEntries$["5"].peek()).toBeUndefined();
    expect(sends$["5"].error.peek()).toBe("no");

    pendingEntries$["5"].set({ progress: 3, at: 1, error: "no" });
    retryUnsent("mangaupdates/5");
    expect(sends$["5"].error.peek()).toBeUndefined();
    expect(pendingEntries$["5"].error.peek()).toBe("no");
    trackerLinks$.set({});
  });

  it("asks again after a discarded new one, and never removes theirs", async () => {
    setEntry(undefined);
    await save(6);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
    discardPending(`mangaupdates/${KEY}`);
    expect(leaves(KEY)).toBe("");

    await save(7);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
    discardPending(`mangaupdates/${KEY}`);
    await localCatalog.remove(KEY, 0);
    // Tracked again on another device, which queues nothing here.
    setEntry({ status: "CURRENT", progress: 9, score: 80 });
    expect(leaves(KEY)).toBe("");
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(site.writes).toEqual([]);
    expect(listed()).toEqual({ list_id: 0, chapter: 5 });
  });

  it("removes nothing once the manga is added back during the read", async () => {
    const removed = localCatalog.delete(KEY);
    if (!removed) throw new Error("Not deleted");
    site.fail = () => {
      site.fail = undefined;
      localCatalog.restore(removed);
      return undefined;
    };
    await sendSaves();
    expect(site.writes).not.toContain("POST /lists/series/delete");
    expect(listed()).toEqual({ list_id: 0, chapter: 5 });
  });

  it("writes nothing once discarded or unlinked during the read", async () => {
    for (const drop of [
      () => discardPending(`mangaupdates/${KEY}`),
      () => unlinkSeries(ID, KEY),
    ]) {
      setEntry({ status: "CURRENT", progress: 5, score: 80 });
      await save(6);
      site.fail = () => {
        drop();
        return undefined;
      };
      await sendSaves();
      site.fail = undefined;
      expect(site.writes).toEqual([]);
      expect(sends$[KEY].peek()).toBeUndefined();
      expect(sent$[KEY].peek()).toBeUndefined();
    }
  });

  it("offers what gets each one sent", async () => {
    const id = `mangaupdates/${KEY}`;
    const label = () => unsentAction(id, unsentError(id)).label;
    await refuse();
    expect(label()).toBe("Retry");
    sends$[KEY].error.set("Example");
    expect(unsentError(id)).toBe("MangaUpdates: Example");
    sends$[KEY].error.set(DIFFERS);
    expect(label()).toBe("Choose");
    mangaupdatesAccount$.token.set(undefined);
    expect(label()).toBe("Sign in");
  });

  it("sends a refused one on Retry", async () => {
    await refuse();
    retryUnsent(`mangaupdates/${KEY}`);
    await sendSaves();
    expect(listed()).toEqual({ list_id: 0, chapter: 6 });
    expect(unsentIds()).toBe("");
  });
});

describe("linking", () => {
  const link = async (keep: "mine" | "theirs") =>
    linkSeries(ID, KEY, "9", await readSides(ID, KEY, "9"), keep);
  const linked = () => linkOf(KEY, "mangaupdates");

  beforeEach(() => setLink(KEY, "mangaupdates", null));

  it("asks only when both sides have data that isn't the same", async () => {
    const differ = async () => (await readSides(ID, KEY, "9")).differ;
    expect(await differ()).toBe(false);
    site.rating = undefined;
    expect(await differ()).toBe(false);
    site.rating = 7;
    expect(await differ()).toBe(true);
    site.rating = 8;
    site.listed = { list_id: 2, chapter: 5 };
    expect(await differ()).toBe(true);
    site.listed = undefined;
    expect(await differ()).toBe(false);
    expect(linked()).toBeUndefined();
    expect(site.writes).toEqual([]);
    site.listed = { list_id: 2, chapter: 5 };
    setEntry(undefined);
    expect(await differ()).toBe(false);
  });

  it("takes MangaUpdates' values and sends nothing back", async () => {
    site.listed = { list_id: 2, chapter: 100 };
    site.rating = 9.5;
    await link("theirs");
    expect(localCatalog.saved(KEY)).toMatchObject({
      status: "COMPLETED",
      progress: 100,
      score: 95,
    });
    expect(linked()).toBe("9");
    expect(sends$.peek()).toEqual({});
  });

  it("keeps its own score when MangaUpdates has none", async () => {
    site.listed = { list_id: 0, chapter: 9 };
    site.rating = undefined;
    await link("theirs");
    expect(localCatalog.saved(KEY)).toMatchObject({ progress: 9, score: 80 });
  });

  it("sends its own values, a lower chapter too", async () => {
    site.listed = { list_id: 2, chapter: 100 };
    site.rating = 9.5;
    await link("mine");
    await sendSaves();
    expect(listed()).toEqual({ list_id: 0, chapter: 5 });
    expect(site.rating).toBe(8);
  });

  it("sends the removal of the series it was linked to before", async () => {
    setLink(KEY, "mangaupdates", "5");
    await localCatalog.remove(KEY, 0);
    expect(sends$[KEY].peek()?.series).toBe("5");
    await link("mine");
    expect(site.writes).toEqual(["POST /lists/series/delete"]);
    expect(sends$.peek()).toEqual({});
  });

  it("waits for a change still to reach AniList", async () => {
    trackerLinks$.set({});
    pendingEntries$[30002].set({ at: 1, progress: 8 });
    await expect(readSides(ID, "30002", "9")).rejects.toThrow("hasn't reached");
    await expect(
      linkSeries(ID, "30002", "9", { differ: false }, "mine"),
    ).rejects.toThrow("hasn't reached");
    expect(linkOf("30002", "mangaupdates")).toBeUndefined();
  });

  it("asks to sign in again when the token is refused", async () => {
    site.fail = () => 401;
    await expect(readSides(ID, KEY, "9")).rejects.toThrow("Sign in");
    expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
  });

  it("unlinks without touching the MangaUpdates list", async () => {
    await link("mine");
    await save(6);
    unlinkSeries(ID, KEY);
    await sendSaves();
    expect(linked()).toBeUndefined();
    expect(site.writes).toEqual([]);
  });

  describe("unlinking with the removal too", () => {
    const REMOVED = ["POST /lists/series/delete"];
    const unlink = () => unlinkSeries(ID, KEY, { remove: true });

    it("takes the series off the list once unlinked, its rating kept", async () => {
      await link("theirs");
      await save(6);
      unlink();
      expect(linked()).toBeUndefined();
      await sendSaves();
      expect(site.writes).toEqual(REMOVED);
      expect(site.rating).toBe(8);
      expect(sends$.peek()).toEqual({});
    });

    it("removes one whose first save never settled", async () => {
      await link("theirs");
      sent$[KEY].set(0);
      unlink();
      await sendSaves();
      expect(site.writes).toEqual(REMOVED);
    });

    it("waits offline, and for a new sign-in", async () => {
      await link("theirs");
      setSystem(false);
      unlink();
      await sendSaves();
      expect(site.writes).toEqual([]);
      setSystem(true);
      networkAnswered();
      mangaupdatesAccount$.token.set(undefined);
      await sendSaves();
      expect(site.writes).toEqual([]);
      mangaupdatesAccount$.token.set("token-2");
      await sendSaves();
      expect(site.writes).toEqual(REMOVED);
    });

    it("goes out before another series is linked, or holds the link", async () => {
      await link("theirs");
      unlink();
      site.fail = (call) => (call.endsWith("/delete") ? 500 : undefined);
      await expect(readSides(ID, KEY, "8")).rejects.toThrow("removal");
      expect(sends$[KEY].peek()).toMatchObject({ remove: true });
      site.fail = undefined;
      await readSides(ID, KEY, "8");
      expect(site.writes).toEqual(REMOVED);
    });

    it("goes out before the same series is linked again", async () => {
      await link("theirs");
      unlink();
      expect((await readSides(ID, KEY, "9")).theirs).toBeUndefined();
      expect(site.writes).toEqual(REMOVED);
      await link("mine");
      await sendSaves();
      expect(site.listed).toEqual({ list_id: 0, chapter: 5 });
    });

    it("goes out before another manga takes the series", async () => {
      await link("theirs");
      unlink();
      await readSides(ID, "local:8", "9");
      expect(site.writes).toEqual(REMOVED);
    });

    it("asks to sign in when the token is refused", async () => {
      await link("theirs");
      unlink();
      site.fail = () => 401;
      await expect(readSides(ID, KEY, "9")).rejects.toThrow("Sign in");
    });

    it.each(["new", "waiting", "discarded"])(
      "is called off by a save of a %s manga with the series",
      async (other) => {
        if (other === "waiting")
          queueSend(ID, "mangaupdates:9", { added: true });
        if (other === "discarded") sent$["mangaupdates:9"].set(0);
        await link("theirs");
        unlink();
        queueSend(ID, "mangaupdates:9", { added: true });
        expect(Object.keys(sends$.peek())).toEqual(["mangaupdates:9"]);
        // What the site holds is the first one's: no conflict, and it can go.
        expect(sends$["mangaupdates:9"].peek()).toMatchObject({ lower: true });
        expect(sends$["mangaupdates:9"].added.peek()).toBeUndefined();
        queueSend(ID, "mangaupdates:9", { remove: true });
        await sendSaves();
        expect(site.writes).toEqual(REMOVED);
      },
    );
  });
});

describe("a removal when its manga moves", () => {
  const TO = "mangaupdates:9";
  const removal = (series: string) =>
    ({ at: 1, series, remove: true }) as const;
  const track = (status: string | undefined) => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error("No docs");
    const manga = { ...docs.progress.manga, [TO]: { updatedAt: 1, status } };
    setLocalDocs({ ...docs, progress: { ...docs.progress, manga } });
  };

  it("still goes when the manga is in no list there", async () => {
    sends$[KEY].set(removal("9"));
    moveSends({ from: KEY, to: TO });
    await sendSaves();
    expect(site.writes).toEqual(["POST /lists/series/delete"]);
    expect(sends$.peek()).toEqual({});
  });

  it("is dropped when the manga is in a list there", async () => {
    track("CURRENT");
    sends$[KEY].set(removal("9"));
    moveSends({ from: KEY, to: TO });
    await sendSaves();
    expect(site.writes).toEqual([]);
    expect(sends$.peek()).toEqual({});
  });

  it("never replaces a save, nor is replaced when of another series", () => {
    const save = { at: 1, series: "9" };
    // [waiting at the old key, at the new one, left at the old, at the new]
    for (const [from, to, left, moved] of [
      [removal("9"), save, undefined, save],
      [removal("5"), save, removal("5"), save],
      [save, removal("5"), removal("5"), save],
      [removal("9"), removal("5"), removal("5"), removal("9")],
      [save, removal("9"), undefined, save],
    ] as const) {
      sends$.set({ [KEY]: { ...from }, [TO]: { ...to } });
      moveSends({ from: KEY, to: TO });
      expect<unknown>(sends$[KEY].peek()).toEqual(left);
      expect(sends$[TO].peek()).toEqual(moved);
    }
  });
});

describe("when it fails", () => {
  it("keeps it while MangaUpdates can't be reached or is failing", async () => {
    for (const failure of ["offline", 500] as const) {
      site.fail = () => failure;
      await save(failure === 500 ? 7 : 6);
      await sendSaves();
      expect(sends$[KEY].peek()?.error).toBeUndefined();
      site.fail = undefined;
      await sendSaves();
      expect(sends$.peek()).toEqual({});
    }
    expect(site.listed?.chapter).toBe(7);
  });

  it("asks nothing while offline", async () => {
    setSystem(false);
    await save(6);
    await sendSaves();
    expect(site.writes).toEqual([]);
    expect(sends$[KEY].peek()).toBeDefined();
  });

  it("holds everything on a 401 and keeps the account's name", async () => {
    site.fail = () => 401;
    await save(6);
    await sendSaves();
    expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
    expect(mangaupdatesAccount$.user.peek()).toEqual({ name: "Example" });
    expect(sends$[KEY].peek()?.error).toBeUndefined();
  });

  it("marks a refused one and stops retrying it until the next save", async () => {
    site.fail = (call) => (call.startsWith("POST") ? 400 : undefined);
    await save(6);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe("MangaUpdates answered 400");
    site.fail = undefined;
    await sendSaves();
    expect(site.writes).toEqual([]);
    await save(7);
    await sendSaves();
    expect(site.listed?.chapter).toBe(7);
  });

  it("keeps the sign-in when only the score is refused", async () => {
    site.fail = (call) => (call.startsWith("PUT") ? 401 : undefined);
    await save(6, 90);
    await sendSaves();
    expect(mangaupdatesAccount$.token.peek()).toBe("token-1");
    expect(sends$[KEY].error.peek()).toBe("MangaUpdates refused the score");
  });
});

describe("AniList manga", () => {
  const date = {
    __typename: "FuzzyDate" as const,
    year: null,
    month: null,
    day: null,
  };
  const entry = (progress: number, score = 80) => ({
    __typename: "MediaList" as const,
    id: 70,
    status: MediaListStatus.Current,
    progress,
    updatedAt: null,
    createdAt: null,
    repeat: 0,
    score,
    startedAt: date,
    completedAt: date,
    notes: null,
    customLists: null,
  });
  const show = (progress: number, score?: number) => {
    cache.writeFragment({
      fragment: MangaTrackingFragmentDoc,
      fragmentName: "MangaTracking",
      data: entry(progress, score),
    });
    cache.writeFragment({
      fragment: MangaMediaFragmentDoc,
      fragmentName: "MangaMedia",
      id: "Media:30002",
      data: {
        __typename: "Media",
        title: {
          __typename: "MediaTitle",
          userPreferred: "Example",
          english: null,
          romaji: null,
          native: null,
        },
        synonyms: [],
        coverImage: {
          __typename: "MediaCoverImage",
          extraLarge: null,
          large: null,
          medium: null,
          color: null,
        },
        genres: [],
        status: null,
        chapters: null,
        mediaListEntry: {
          __typename: "MediaList",
          id: 70,
          status: MediaListStatus.Current,
          progress,
        },
      },
    });
  };
  const saveAnilist = (progress: number) =>
    saveTracking(30002, { mediaId: 30002, id: 70, progress, score: 80 });

  beforeEach(() => {
    trackerLinks$.set({ "30002": { mangaupdates: "9" } });
    show(5);
    mutate = async () => {
      show(6);
      return { data: { SaveMediaListEntry: entry(6) } };
    };
  });

  it("sends once AniList has the save", async () => {
    await saveAnilist(6);
    await sendSaves();
    expect(site.writes).toEqual(["POST /lists/series/update"]);
    expect(site.listed?.chapter).toBe(6);
  });

  it("sends nothing AniList refused", async () => {
    mutate = async () => {
      throw new Error("Refused");
    };
    await saveAnilist(6).catch(() => {});
    expect(sends$.peek()).toEqual({});
  });

  it("waits while a newer change is still to reach AniList", async () => {
    await saveAnilist(6);
    pendingEntries$[30002].set({ at: 1, progress: 8 });
    await sendSaves();
    expect(site.writes).toEqual([]);
    pendingEntries$[30002].delete();
    await sendSaves();
    expect(site.listed?.chapter).toBe(6);
  });

  it("goes out by itself once AniList has that change", async () => {
    await saveAnilist(6);
    pendingEntries$[30002].set({ at: 1, edits: { score: 80 } });
    await sendSaves();
    jest.useFakeTimers();
    try {
      // Nothing else starts it: AniList took no change this site keeps.
      pendingEntries$[30002].delete();
      jest.advanceTimersByTime(5_000);
    } finally {
      jest.useRealTimers();
    }
    for (let i = 0; i < 200 && !site.writes.length; i++) await Bun.sleep(1);
    expect(site.listed?.chapter).toBe(6);
  });

  it("waits for a change that failed to reach AniList during the read", async () => {
    await saveAnilist(6);
    site.fail = () => {
      pendingEntries$[30002].set({ at: 1, progress: 8 });
      return undefined;
    };
    await sendSaves();
    expect(site.writes).toEqual([]);
  });

  it("removes the series with the entry", async () => {
    mutate = async () => {
      fileDeleted(cache, 1, 30002, 70);
      return { data: { DeleteMediaListEntry: { deleted: true } } };
    };
    const answered = query;
    query = async () => {
      throw new Error("Refused");
    };
    await removeTracking(30002, 70);
    await sendSaves();
    query = answered;
    expect(site.writes).toEqual(["POST /lists/series/delete"]);
  });
});

it("has a client for every site but AniList", () => {
  expect(trackers.map((t) => t.id)).toEqual(PARALLEL.map((t) => t.id));
});

describe("a second tracker", () => {
  const FAKE = "myanimelist";
  let held: Listed | null = null;
  let score = 0;
  let busy = false;
  let slow: Promise<void> | undefined;
  /** Scores 0 to 10 with no decimals. */
  const fake: Tracker = {
    id: FAKE,
    name: "Example",
    api: "",
    site: "",
    mangaUrl: (id) => `https://example.com/${id}`,
    signIn: async (name) => ({ token: "token-f", name }),
    signOut: async () => {},
    search: async () => ({ series: [], hasNextPage: false }),
    getSeries: async (id) => ({
      id,
      title: `Example ${id}`,
      synonyms: [],
      cover: { large: null, medium: null },
      type: null,
      completed: null,
      status: null,
      chapters: null,
      year: null,
      genres: [],
      description: null,
      url: "",
    }),
    read: async () => {
      await slow;
      if (busy) throw new TrackerBusyError("busy");
      return held;
    },
    save: async (_token, _series, next) => {
      held = next;
    },
    remove: async () => {
      held = null;
    },
    readScore: async () => score,
    saveScore: async (_token, _series, next) => {
      score = next;
    },
    statusFor: (status) => status,
    toScore: (hundred) => Math.round(hundred / 10),
    fromScore: (own) => own * 10,
  };

  beforeEach(async () => {
    [held, score, busy] = [null, 0, false];
    trackers.push(fake);
    await signIn(FAKE, "typed", "password-1");
    setLink(KEY, FAKE, "4");
  });
  afterEach(() => {
    signOut(FAKE);
    trackers.splice(trackers.indexOf(fake), 1);
  });

  it("gets each save too, in its own scale", async () => {
    await save(6, 85);
    await sendSaves();
    expect(held).toEqual({ status: MediaListStatus.Current, chapter: 6 });
    expect(score).toBe(9);
    expect(site.listed?.chapter).toBe(6);
    expect(site.rating).toBe(8.5);
    expect(leaves(KEY)).toBe("MangaUpdates and Example");
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(held).toBeNull();
    expect(listed()).toBeUndefined();
  });

  it("keeps what it's too busy for, holding back no other", async () => {
    busy = true;
    await save(6);
    await sendSaves();
    expect(site.listed?.chapter).toBe(6);
    expect(waitingIds()).toBe(`${FAKE}/${KEY}`);
    busy = false;
    await sendSaves();
    expect(waitingIds()).toBe("");
  });

  it("holds back no other while it answers slowly", async () => {
    let answerNow = () => {};
    slow = new Promise((done) => {
      answerNow = done;
    });
    await save(6);
    const sending = sendSaves();
    await Bun.sleep(5);
    await save(7);
    void sendSaves();
    await Bun.sleep(5);
    expect(site.listed?.chapter).toBe(7);
    slow = undefined;
    answerNow();
    await sending;
    expect(held?.chapter).toBe(7);
  });

  it("links a manga tracked on another site, kept as it moves there", () => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error("No docs");
    const to = "mangaupdates:9";
    moveLinks({ from: KEY, to }, () =>
      setLocalDocs({
        ...docs,
        progress: {
          ...docs.progress,
          manga: { [to]: { status: "CURRENT", updatedAt: 1 } },
        },
      }),
    );
    expect(linkOf(to, FAKE)).toBe("4");
    setLink(to, FAKE, null);
    expect(linkOf(to, FAKE)).toBeUndefined();
  });

  it("names a manga tracked from it, once its series is read", async () => {
    await fetchSeries(FAKE, "12");
    expect(seriesOf(FAKE).byId.peek()?.["12"]?.title).toBe("Example 12");
    expect(seriesOf(ID).byId.peek()?.["12"]).toBeUndefined();
  });

  it("links and unlinks on its own", async () => {
    const sides = await readSides(FAKE, KEY, "5");
    await linkSeries(FAKE, KEY, "5", sides, "mine");
    expect(sendsOf(FAKE)[KEY].peek()?.series).toBe("5");
    unlinkSeries(FAKE, KEY);
    expect(sendsOf(FAKE).peek()).toEqual({});
    expect([linkOf(KEY, FAKE), linkOf(KEY, ID)]).toEqual([undefined, "9"]);
  });
});
