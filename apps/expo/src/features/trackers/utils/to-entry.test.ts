import { describe, expect, it } from "bun:test";
import type { Series } from "../tracker";
import { placeholderEntry, seriesEntry } from "./to-entry";

const series: Series = {
  id: "55808135203",
  title: "Example",
  synonyms: ["Example Alt"],
  cover: { large: "https://cdn.test/a.jpg", medium: null },
  type: "Manhwa",
  completed: true,
  status: "120 Chapters (Complete)",
  chapters: 120,
  year: 2021,
  genres: ["Action"],
  description: "Text",
  url: "https://www.mangaupdates.com/series/abc/example",
};

describe("seriesEntry", () => {
  it("reads a series as AniList's media shape", () => {
    expect(seriesEntry(series).title).toEqual({ userPreferred: "Example" });
    expect(seriesEntry(series)).toMatchObject({
      id: 55808135203,
      coverImage: {
        large: "https://cdn.test/a.jpg",
        medium: "https://cdn.test/a.jpg",
      },
      format: "MANGA",
      countryOfOrigin: "KR",
      status: "FINISHED",
      chapters: 120,
      startDate: { year: 2021 },
    });
    expect(
      seriesEntry({ ...series, type: "Novel", completed: false }),
    ).toMatchObject({
      format: "NOVEL",
      countryOfOrigin: null,
      status: "RELEASING",
    });
  });

  it("leaves the status out when a search didn't say", () => {
    expect(seriesEntry({ ...series, completed: null }).status).toBeNull();
  });

  it("names a series not read yet by its site and id", () => {
    expect(placeholderEntry("MangaUpdates", "12").title.userPreferred).toBe(
      "MangaUpdates 12",
    );
  });
});
