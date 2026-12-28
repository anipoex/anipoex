import { describe, expect, it } from "bun:test";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import type { Series } from "@/features/trackers/tracker";
import { seriesResults } from "./series-results";

const series = (id: string): Series => ({
  id,
  title: `Example ${id}`,
  synonyms: [],
  cover: { large: null, medium: null },
  type: "Manga",
  completed: false,
  status: null,
  chapters: null,
  year: null,
  genres: [],
  description: null,
  url: `https://example.test/${id}`,
});

const keys = (r: MangaEntry[]) => r.map((m) => m.key);

describe("seriesResults", () => {
  it("keys results by the site's id, and shows a tracked one as its entry", () => {
    const tracked = { id: 2, key: "mangaupdates:2" } as unknown as MangaEntry;
    const results = seriesResults(
      "mangaupdates",
      [series("1"), series("2")],
      (key) => (key === "mangaupdates:2" ? tracked : undefined),
    );
    expect(results[0]).toMatchObject({
      key: "mangaupdates:1",
      title: { userPreferred: "Example 1" },
      mediaListEntry: null,
    });
    expect(results[1]).toBe(tracked);
  });

  it("lists a series once, across pages too", () => {
    const seen = new Set(["mangaupdates:1"]);
    const page = [series("1"), series("2"), series("2"), series("3")];
    expect(
      keys(seriesResults("mangaupdates", page, () => undefined, seen)),
    ).toEqual(["mangaupdates:2", "mangaupdates:3"]);
  });

  it("lists a series a local manga holds once, under the local key", () => {
    const local = { id: 9, key: "local:9" } as unknown as MangaEntry;
    const seen = new Set(["local:9"]);
    const held = seriesResults(
      "mangaupdates",
      [series("4"), series("5")],
      (key) => (key === "mangaupdates:4" ? local : undefined),
    );
    expect(held[0]).toBe(local);
    expect(
      keys(seriesResults("mangaupdates", [series("4")], () => local, seen)),
    ).toEqual([]);
  });
});
