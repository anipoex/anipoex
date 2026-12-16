import { describe, expect, it, mock } from "bun:test";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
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
mock.module("@/graphql/client", () => mockClient({ client }));
mock.module("@/state/session", () => ({
  session$: observable({ token: "token", user: { id: 1 } }),
}));

const { anilistCatalog, catalogFor } = await import("./catalog");
const { mangaKey } = await import("./manga-key");

describe("catalogFor", () => {
  it("picks AniList for an AniList key", () => {
    expect(catalogFor(mangaKey("anilist", 4301))).toBe(anilistCatalog);
  });

  it("refuses any other source until it has a catalog", () => {
    expect(() => catalogFor(mangaKey("local", "4301"))).toThrow();
    expect(() => catalogFor(mangaKey("mangaupdates", "4301"))).toThrow();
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
