import { afterAll, describe, expect, it, mock } from "bun:test";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";

const mutations: { variables: unknown; context: Record<string, unknown> }[] =
  [];
const client = {
  mutate: async (options: {
    variables: unknown;
    context: Record<string, unknown>;
  }) => {
    mutations.push(options);
    return { data: { SaveMediaListEntry: { id: 4302 } } };
  },
};
mock.module("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success", Error: "error" },
  notificationAsync: async () => {},
  selectionAsync: async () => {},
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
mock.module("@/graphql/client", () => mockClient({ client }));
mock.module("@/state/session", () => ({
  session$: observable({ token: "token", user: { id: 1 } }),
}));

const { anilistCatalog, catalogFor, localCatalog } = await import("./catalog");
const { localCatalog$, resetLocalCatalog, setLocalDocs } = await import(
  "@/features/local-catalog/state/local-catalog"
);
const { mangaKey } = await import("./manga-key");
const { editLocal, localMembership } = await import("./local-edit");
const { setStatus } = await import("./tracking-form");
type TrackingForm = import("./tracking-form").TrackingForm;

describe("catalogFor", () => {
  it("picks AniList for an AniList key", () => {
    expect(catalogFor(mangaKey("anilist", 4301))).toBe(anilistCatalog);
  });

  it("picks the local catalog for a local key, and refuses trackers", () => {
    expect(catalogFor(mangaKey("local", "4301"))).toBe(localCatalog);
    expect(() => catalogFor(mangaKey("mangaupdates", "4301"))).toThrow();
  });
});

describe("localCatalog", () => {
  afterAll(resetLocalCatalog);

  it("lists the docs' manga, finds one by key, and saves into the copy", async () => {
    setLocalDocs({
      catalog: {
        updatedAt: 1,
        manga: [{ id: 4301, title: { userPreferred: "Example" } }],
        anime: [],
      },
      progress: {
        version: 1,
        updatedAt: 1,
        manga: { "4301": { status: "PLANNING", updatedAt: 1 } },
        anime: {},
      },
    });
    const key = mangaKey("local", "4301");
    expect(localCatalog.list().map((m) => m.key)).toEqual([key]);
    expect(localCatalog.entry(key)?.media.mediaListEntry?.status).toBe(
      MediaListStatus.Planning,
    );
    expect(localCatalog.entry(mangaKey("local", "1"))).toBeUndefined();
    localCatalog$.dirty.set(false);

    // The viewer has no score format yet: 10 points, so 8 is 80 of 100.
    const saved = await localCatalog.saveProgress(key, {
      mediaId: 4301,
      status: MediaListStatus.Current,
      progress: 1,
      score: 8,
    });
    expect(saved).toEqual({ id: 4301, status: MediaListStatus.Current });
    expect(localCatalog$.dirty.peek()).toBe(true);
    expect(localCatalog.entry(key)?.media.mediaListEntry?.progress).toBe(1);
    expect(localCatalog$.docs.peek()?.progress.manga["4301"]).toMatchObject({
      status: "CURRENT",
      progress: 1,
      score: 80,
    });

    // 83 reads as 8 here: saving 8 again keeps the 83 another app wrote.
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error("no docs");
    setLocalDocs({
      ...docs,
      progress: {
        ...docs.progress,
        manga: {
          "4301": { status: "CURRENT", progress: 1, score: 83, updatedAt: 2 },
        },
      },
    });
    await localCatalog.saveProgress(key, {
      mediaId: 4301,
      progress: 2,
      score: 8,
    });
    expect(localCatalog$.docs.peek()?.progress.manga["4301"]?.score).toBe(83);

    await localCatalog.remove(key, 4301);
    expect(localCatalog.entry(key)?.media.mediaListEntry).toBeFalsy();
    expect(localCatalog$.docs.peek()?.progress.manga["4301"]).toMatchObject({
      progress: 2,
      score: 83,
    });
  });
});

describe("editLocal", () => {
  afterAll(resetLocalCatalog);

  it("edits with the sheet's rules, and saves nothing unchanged", async () => {
    setLocalDocs({
      catalog: {
        updatedAt: 1,
        manga: [
          { id: 4303, chapters: 10, title: { userPreferred: "Example" } },
        ],
        anime: [],
      },
      progress: {
        version: 1,
        updatedAt: 1,
        manga: { "4303": { progress: 4, score: 83, updatedAt: 1 } },
        anime: {},
      },
    });
    const key = mangaKey("local", "4303");
    expect(localMembership(key)).toEqual({ status: undefined, lists: [] });

    await editLocal(key, (form, total) =>
      setStatus(form, MediaListStatus.Planning, total, new Date(2026, 0, 1)),
    );
    expect(localCatalog$.docs.peek()?.progress.manga["4303"]).toMatchObject({
      status: "PLANNING",
      progress: 4,
      score: 83,
    });

    const lists = (form: TrackingForm) => ({
      ...form,
      customLists: ["Favorites"],
    });
    expect(await editLocal(key, lists)).toBe(true);
    expect(await editLocal(key, lists)).toBe(false);
    expect(localMembership(key)).toEqual({
      status: MediaListStatus.Planning,
      lists: ["Favorites"],
    });

    // Completed on the sheet's rules: progress runs to the last chapter.
    await editLocal(key, (form, total) =>
      setStatus(form, MediaListStatus.Completed, total, new Date(2026, 0, 2)),
    );
    expect(localCatalog$.docs.peek()?.progress.manga["4303"]).toMatchObject({
      status: "COMPLETED",
      progress: 10,
      score: 83,
      customLists: ["Favorites"],
    });
  });
});

describe("localCatalog restore", () => {
  afterAll(resetLocalCatalog);

  it("puts back a record as it was, lists with no status included", async () => {
    const record = { progress: 4, customLists: ["Favorites"], updatedAt: 1 };
    setLocalDocs({
      catalog: {
        updatedAt: 1,
        manga: [
          { id: 4304, title: { userPreferred: "Example" } },
          { id: 4305, title: { userPreferred: "Example 2" } },
        ],
        anime: [],
      },
      progress: {
        version: 1,
        updatedAt: 1,
        manga: { "4304": record },
        anime: {},
      },
    });
    const kept = mangaKey("local", "4304");
    const fresh = mangaKey("local", "4305");
    const before = [localCatalog.saved(kept), localCatalog.saved(fresh)];
    const planning = (form: TrackingForm, total?: number | null) =>
      setStatus(form, MediaListStatus.Planning, total, new Date(2026, 0, 1));
    await editLocal(kept, planning);
    await editLocal(fresh, planning);

    localCatalog.restore(kept, before[0]);
    localCatalog.restore(fresh, before[1]);
    expect(localCatalog$.docs.peek()?.progress.manga).toEqual({
      "4304": record,
    });
  });
});

describe("anilistCatalog", () => {
  it("saves through AniList and keeps queueing offline", async () => {
    const saved = await anilistCatalog.saveProgress(
      mangaKey("anilist", 4301),
      { mediaId: 4301, progress: 3, score: 0 },
      { queueOffline: true },
    );
    expect(saved?.id).toBe(4302);
    expect(mutations.at(-1)?.variables).toEqual({
      mediaId: 4301,
      progress: 3,
      score: 0,
    });
    expect(mutations.at(-1)?.context.queueOffline).toBe(true);
  });
});
