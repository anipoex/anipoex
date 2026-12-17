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
const { resetLocalCatalog, setLocalDocs } = await import(
  "@/features/local-catalog/state/local-catalog"
);
const { mangaKey } = await import("./manga-key");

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

  it("lists the docs' manga and finds one by key, but saves nothing yet", async () => {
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
    await expect(
      localCatalog.saveProgress(key, { mediaId: 4301, progress: 1, score: 0 }),
    ).rejects.toThrow("Tracking local manga comes next");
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
