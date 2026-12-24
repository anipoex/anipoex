import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
} from "bun:test";
import { InMemoryCache } from "@apollo/client";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus, ScoreFormat } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";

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
mock.module("@/graphql/client", () =>
  mockClient({
    cache,
    // Coming back online also wakes send-pending, when another test loaded it.
    client: {
      mutate: () => mutate(),
      query: async () => ({ data: {} }),
      refetchQueries: async () => [],
    },
  }),
);
const session$ = observable({
  token: "token",
  user: { id: 1, scoreFormat: ScoreFormat.Point_100 },
});
mock.module("@/state/session", () => ({ session$ }));

const { linkOf, setLink } = await import("../../state/links");
const { networkAnswered, setSystem } = await import("@/state/network");
const { resetLocalCatalog, setLocalDocs, localCatalog$ } = await import(
  "@/features/local-catalog/state/local-catalog"
);
const { localCatalog } = await import("@/features/manga/utils/catalog");
const { removeTracking, saveTracking } = await import(
  "@/features/manga/utils/save-tracking"
);
const { pendingEntries$ } = await import(
  "@/features/manga/state/pending-entries"
);
const { MangaMediaFragmentDoc, MangaTrackingFragmentDoc } = await import(
  "@/features/manga/graphql/manga-fragments.generated"
);
const { mangaupdates } = await import("../../definitions");
const { trackerLinks$ } = await import("../../state/tracker-links");
const { resetTrackerRequests } = await import("../../utils/request");
const { signOut } = await import("../sign-in");
const { mangaupdatesAccount$ } = await import("./account");
const { linkSeries, readSides, unlinkSeries } = await import("./link");
const { sendNow, sendSaves } = await import("./send");
const { moveSend, removesSent, sends$, sent$ } = await import("./sends");
const { unsentAction, unsentError } = await import(
  "@/features/activity/utils/unsent"
);
const { DIFFERS } = await import("../utils/row-state");
const { discardPending, retryUnsent } = await import(
  "@/features/activity/utils/actions"
);
const { pendingCount, stuckCount, unsentIds, waitingIds } = await import(
  "@/features/activity/utils/to-send"
);

const KEY = "local:7";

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
    signOut();
    expect(sends$.peek()).toEqual({});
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
    unlinkSeries(KEY);
    expect(sent$[KEY].peek()).toBeUndefined();
    sent$[KEY].set(1);
    signOut();
    expect(sent$.peek()).toEqual({});
  });

  it("moves with the manga", () => {
    sent$[KEY].set(5);
    moveSend({ from: KEY, to: "5" as never });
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
    await sendNow(KEY);
    expect(listed()).toEqual({ list_id: 0, chapter: 9 });
    expect(site.rating).toBe(9);
  });

  it("leaves a rating alone when there is no score here", async () => {
    setEntry({ status: "CURRENT", progress: 9, score: 0 });
    await sendNow(KEY);
    expect(site.rating).toBe(8);
  });

  it("retries a removal as a removal", async () => {
    site.fail = () => 400;
    await localCatalog.remove(KEY, 0);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBeTruthy();
    site.fail = undefined;
    await sendNow(KEY);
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
    expect(removesSent(KEY)).toBe(false);

    await save(7);
    await sendSaves();
    expect(sends$[KEY].error.peek()).toBe(DIFFERS);
    discardPending(`mangaupdates/${KEY}`);
    await localCatalog.remove(KEY, 0);
    // Tracked again on another device, which queues nothing here.
    setEntry({ status: "CURRENT", progress: 9, score: 80 });
    expect(removesSent(KEY)).toBe(false);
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
      () => unlinkSeries(KEY),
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
    linkSeries(KEY, "9", await readSides(KEY, "9"), keep);
  const linked = () => linkOf(KEY, "mangaupdates");

  beforeEach(() => setLink(KEY, "mangaupdates", null));

  it("asks only when both sides have data that isn't the same", async () => {
    const differ = async () => (await readSides(KEY, "9")).differ;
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

  it("drops what waited for the series it was linked to before", async () => {
    setLink(KEY, "mangaupdates", "5");
    await localCatalog.remove(KEY, 0);
    expect(sends$[KEY].peek()?.series).toBe("5");
    await link("mine");
    expect(sends$.peek()).toEqual({});
  });

  it("waits for a change still to reach AniList", async () => {
    trackerLinks$.set({});
    pendingEntries$[30002].set({ at: 1, progress: 8 });
    await expect(readSides("30002", "9")).rejects.toThrow("hasn't reached");
    await expect(
      linkSeries("30002", "9", { differ: false }, "mine"),
    ).rejects.toThrow("hasn't reached");
    expect(linkOf("30002", "mangaupdates")).toBeUndefined();
  });

  it("asks to sign in again when the token is refused", async () => {
    site.fail = () => 401;
    await expect(readSides(KEY, "9")).rejects.toThrow("Sign in");
    expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
  });

  it("unlinks without touching the MangaUpdates list", async () => {
    await link("mine");
    await save(6);
    unlinkSeries(KEY);
    await sendSaves();
    expect(linked()).toBeUndefined();
    expect(site.writes).toEqual([]);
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
    mutate = async () => ({
      data: { DeleteMediaListEntry: { deleted: true } },
    });
    await removeTracking(30002, 70);
    await sendSaves();
    expect(site.writes).toEqual(["POST /lists/series/delete"]);
  });
});
