import { describe, expect, it, mock } from "bun:test";
import { mangaKey } from "@/features/manga/utils/manga-key";
import type { Series } from "@/features/trackers/tracker";
import { findTwin, type Owned } from "./find-twin";

const hit = (id: number, english: string, onList = false) =>
  ({
    id,
    title: { userPreferred: english, english, romaji: null, native: null },
    synonyms: [],
    mediaListEntry: onList ? { id: 1 } : null,
  }) as never;

const series = (id: string, title: string, synonyms: string[] = []) =>
  ({ id, title, synonyms }) as Series;

const owned: Owned[] = [
  {
    key: mangaKey("local", "9101"),
    title: "Example Local",
    titles: ["Example Local", "Other Example"],
  },
];

const none = { owned: [], online: true };

describe("findTwin", () => {
  it("finds your own manga by a synonym before asking any site", async () => {
    const anilist = mock(async () => []);
    expect(
      await findTwin(["other example!"], { owned, online: true, anilist }),
    ).toEqual({
      kind: "yours",
      key: mangaKey("local", "9101"),
      title: "Example Local",
    });
    expect(anilist).not.toHaveBeenCalled();
  });

  it("takes AniList's top hit, as yours when it's on your list", async () => {
    expect(
      await findTwin(["Example A"], {
        ...none,
        anilist: async () => [hit(30001, "Example A")],
      }),
    ).toEqual({ kind: "anilist", id: "30001", title: "Example A" });
    expect(
      await findTwin(["Example A"], {
        ...none,
        anilist: async () => [hit(30001, "Example A", true)],
      }),
    ).toEqual({
      kind: "yours",
      key: mangaKey("anilist", 30001),
      title: "Example A",
    });
  });

  it("asks MangaUpdates when AniList has none or fails", async () => {
    const mangaupdates = async () => [series("77", "Example B", ["Ex B"])];
    expect(
      await findTwin(["Ex B"], {
        ...none,
        anilist: async () => [hit(30002, "Something Else")],
        sites: [{ id: "mangaupdates", search: mangaupdates }],
      }),
    ).toEqual({ kind: "mangaupdates", id: "77", title: "Example B" });
    expect(
      await findTwin(["Ex B"], {
        ...none,
        anilist: () => Promise.reject(new Error("down")),
        sites: [{ id: "mangaupdates", search: mangaupdates }],
      }),
    ).toEqual({ kind: "mangaupdates", id: "77", title: "Example B" });
    expect(
      await findTwin(["Example C"], {
        ...none,
        anilist: async () => [],
        sites: [
          {
            id: "mangaupdates",
            search: () => Promise.reject(new Error("down")),
          },
        ],
      }),
    ).toBeUndefined();
  });

  it("skips a site that doesn't answer in time, or MangaUpdates' near miss", async () => {
    expect(
      await findTwin(["Example D"], {
        ...none,
        anilist: () => new Promise(() => {}),
        sites: [
          {
            id: "mangaupdates",
            search: async () => [series("78", "Example D2")],
          },
        ],
        waitMs: 10,
      }),
    ).toBeUndefined();
    expect(
      await findTwin(["Example D"], {
        ...none,
        anilist: async () => [],
        sites: [{ id: "mangaupdates", search: () => new Promise(() => {}) }],
        waitMs: 10,
      }),
    ).toBeUndefined();
  });

  it("reads nothing offline", async () => {
    const anilist = mock(async () => []);
    const mangaupdates = mock(async () => []);
    expect(
      await findTwin(["Example"], {
        owned: [],
        online: false,
        anilist,
        sites: [{ id: "mangaupdates", search: mangaupdates }],
      }),
    ).toBeUndefined();
    expect(anilist).not.toHaveBeenCalled();
    expect(mangaupdates).not.toHaveBeenCalled();
  });
});
