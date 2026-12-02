import { describe, expect, test } from "bun:test";
import type { SearchParams } from "@/features/manga/utils/search-params";
import { MediaFormat, MediaStatus } from "@/graphql/types.generated";
import { recommendedList, titleMatches } from "./recommended-list";

const manga = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: { romaji: `Manga ${id}` },
  genres: ["Action"],
  status: MediaStatus.Releasing,
  format: MediaFormat.Manga,
  countryOfOrigin: "KR",
  startDate: { year: 2020, month: 5, day: 1 },
  chapters: 100,
  volumes: 10,
  trending: 1,
  popularity: 1,
  favourites: 5,
  weightedScore: 70,
  ...extra,
});

const ids = (list: { id: number }[]) => list.map((x) => x.id);

describe("recommendedList", () => {
  const ranked = [
    manga(1),
    manga(2, {
      title: { romaji: "Alpha" },
      genres: ["Drama"],
      status: MediaStatus.Finished,
      countryOfOrigin: "JP",
      startDate: { year: 2010, month: 1, day: 1 },
      chapters: 300,
      volumes: null,
      popularity: 50,
      favourites: 1,
      weightedScore: null,
    }),
    manga(3, {
      format: MediaFormat.OneShot,
      countryOfOrigin: "JP",
      title: { romaji: "Xing Wu Shen Jue" },
      startDate: { year: 2020, month: 9, day: null },
      chapters: null,
      volumes: 1,
      trending: 9,
      favourites: 90,
      weightedScore: 80,
    }),
  ];
  const list = (params: SearchParams) =>
    ids(recommendedList(ranked, { recommended: true, ...params }));

  test("keeps the ranking with nothing to narrow or sort", () => {
    expect(list({ recommended: true })).toEqual([1, 2, 3]);
    expect(list({ recommended: true, sort: "relevance" })).toEqual([1, 2, 3]);
  });

  test("narrows by each filter as AniList's search would", () => {
    expect(list({ genre: "Drama" })).toEqual([2]);
    expect(list({ status: "finished" })).toEqual([2]);
    expect(list({ format: "manga" })).toEqual([1, 2]);
    expect(list({ format: "one-shot" })).toEqual([3]);
    expect(list({ country: "JP" })).toEqual([2, 3]);
    expect(list({ country: "KR" })).toEqual([1]);
  });

  test("a year is the year it started, not since", () => {
    expect(list({ year: 2020 })).toEqual([1, 3]);
    expect(list({ year: 2010 })).toEqual([2]);
    expect(list({ year: 2015 })).toEqual([]);
  });

  test("a range keeps both ends and leaves out a missing value", () => {
    expect(list({ years: { min: 2010, max: 2010 } })).toEqual([2]);
    expect(list({ years: { min: 2011 } })).toEqual([1, 3]);
    expect(list({ chapters: { min: 100, max: 300 } })).toEqual([1, 2]);
    expect(list({ chapters: { max: 99 } })).toEqual([]);
    expect(list({ volumes: { min: 1, max: 10 } })).toEqual([1, 3]);
  });

  test("narrows by text and filters together", () => {
    expect(list({ q: "shen" })).toEqual([3]);
    expect(list({ q: "shen", country: "KR" })).toEqual([]);
  });

  test("sorts by the field, a tie in rank order, no value last", () => {
    expect(list({ sort: "trending" })).toEqual([3, 1, 2]);
    expect(list({ sort: "popularity" })).toEqual([2, 1, 3]);
    expect(list({ sort: "score" })).toEqual([3, 1, 2]);
    expect(list({ sort: "favorites" })).toEqual([3, 1, 2]);
  });

  test("sorts titles A to Z, newest added and released first", () => {
    expect(list({ sort: "title" })).toEqual([2, 1, 3]);
    expect(list({ sort: "added" })).toEqual([3, 2, 1]);
    expect(list({ sort: "released" })).toEqual([3, 1, 2]);
  });

  test("leaves out one with no start year when a year is asked", () => {
    expect(
      ids(recommendedList([manga(4, { startDate: null })], { year: 2000 })),
    ).toEqual([]);
  });
});

describe("titleMatches", () => {
  const manga = {
    title: {
      userPreferred: "Title Wu Shen Jue",
      romaji: "Title Wu Shen Jue",
      english: "Astral Example",
      native: "星武神诀",
    },
    synonyms: ["Pokémon Côté", null],
  };

  test("finds a word inside any title, in any case", () => {
    expect(titleMatches(manga, "shen")).toBe(true);
    expect(titleMatches(manga, "ASTRAL")).toBe(true);
    expect(titleMatches(manga, "武神")).toBe(true);
  });

  test("ignores accents and punctuation both ways", () => {
    expect(titleMatches(manga, "pokemon cote")).toBe(true);
    expect(
      titleMatches({ title: { romaji: "Kimetsu no Yaiba" } }, "Kimetsu-no"),
    ).toBe(true);
  });

  test("misses what no title holds; empty text keeps all", () => {
    expect(titleMatches(manga, "murim")).toBe(false);
    expect(titleMatches(manga, "  ")).toBe(true);
    expect(titleMatches({ title: null, synonyms: null }, "x")).toBe(false);
  });
});
