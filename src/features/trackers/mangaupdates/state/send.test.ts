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
    client: { mutate: () => mutate(), refetchQueries: async () => [] },
  }),
);
const session$ = observable({
  token: "token",
  user: { id: 1, scoreFormat: ScoreFormat.Point_100 },
});
mock.module("@/state/session", () => ({ session$ }));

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
const { sendSaves } = await import("./send");
const { DIFFERS, sends$ } = await import("./sends");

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
