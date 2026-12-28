import { describe, expect, it } from "bun:test";
import type { CachedSeries } from "../state/series";
import { isStale, SERIES_TTL_MS, seriesManga } from "./series-manga";

const cached: CachedSeries = {
  id: "55808135203",
  title: "Example",
  synonyms: [],
  cover: { large: null, medium: null },
  type: "Manga",
  completed: null,
  status: null,
  chapters: null,
  year: null,
  genres: [],
  description: null,
  url: "https://example.test/55808135203",
  fetchedAt: 1000,
};

describe("seriesManga", () => {
  it("keys the series, with no list entry, and keeps one object per copy", () => {
    const manga = seriesManga("mangaupdates", cached);
    expect(manga.key).toBe("mangaupdates:55808135203");
    expect(manga.media.mediaListEntry).toBeNull();
    expect(seriesManga("mangaupdates", cached)).toBe(manga);
    expect(seriesManga("mangaupdates", { ...cached })).not.toBe(manga);
  });
});

describe("isStale", () => {
  it("reads a missing or week-old series again", () => {
    expect(isStale(undefined, 0)).toBe(true);
    expect(isStale(cached, 1000 + SERIES_TTL_MS)).toBe(false);
    expect(isStale(cached, 1001 + SERIES_TTL_MS)).toBe(true);
  });
});
