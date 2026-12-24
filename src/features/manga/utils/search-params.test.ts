import { describe, expect, test } from "bun:test";
import { MediaFormat, MediaSort, MediaStatus } from "@/graphql/types.generated";
import {
  filterCount,
  narrowsRecommended,
  normalizeRange,
  parseRange,
  parseSearchParams,
  RANGE_LIMITS,
  sortOf,
  toRouteParams,
  toSearchVariables,
  toSetParams,
  withoutFilters,
  withRecommended,
  withSource,
} from "./search-params";

describe("parseSearchParams", () => {
  test("trims the query", () => {
    expect(parseSearchParams({ q: "  chain  " })).toEqual({ q: "chain" });
  });

  test("drops a blank query", () => {
    expect(parseSearchParams({ q: "   " })).toEqual({});
  });

  test("takes the first value of a repeated param", () => {
    expect(parseSearchParams({ q: ["a", "b"] })).toEqual({ q: "a" });
  });

  test("drops values it doesn't know", () => {
    expect(
      parseSearchParams({
        format: "foo",
        sort: "x",
        year: "abc",
        country: "US",
      }),
    ).toEqual({});
  });

  test("drops a year that isn't four digits", () => {
    expect(parseSearchParams({ year: "500000" })).toEqual({});
  });

  test("reads the year as a number", () => {
    expect(parseSearchParams({ year: "2025" })).toEqual({ year: 2025 });
  });

  test("reads an old manhwa or manhua link as its country", () => {
    expect(parseSearchParams({ format: "manhwa" })).toEqual({ country: "KR" });
    expect(parseSearchParams({ format: "manhua" })).toEqual({ country: "CN" });
    expect(parseSearchParams({ format: "manhwa", country: "JP" })).toEqual({
      country: "JP",
    });
  });

  test("reads the ranges", () => {
    expect(
      parseSearchParams({ years: "2012-2020", chapters: "85-", volumes: "-9" }),
    ).toEqual({
      years: { min: 2012, max: 2020 },
      chapters: { min: 85, max: undefined },
      volumes: { min: undefined, max: 9 },
    });
  });
});

describe("parseRange", () => {
  test("swaps reversed ends", () => {
    expect(parseRange("chapters", "196-85")).toEqual({ min: 85, max: 196 });
  });

  test("drops an end at the control's limit, and the range with both", () => {
    const { min, max } = RANGE_LIMITS.chapters;
    expect(parseRange("chapters", `${min}-196`)).toEqual({
      min: undefined,
      max: 196,
    });
    expect(parseRange("chapters", `${min}-${max}`)).toBeUndefined();
    expect(normalizeRange("volumes", { min: 0, max: 50 })).toBeUndefined();
  });

  test("ignores anything else", () => {
    expect(parseRange("years", "abc")).toBeUndefined();
    expect(parseRange("years", "-")).toBeUndefined();
    expect(parseRange("years", undefined)).toBeUndefined();
  });
});

describe("toSearchVariables", () => {
  test("sorts a text search by match", () => {
    expect(toSearchVariables({ q: "x" }, 1).sort).toEqual([
      MediaSort.SearchMatch,
    ]);
  });

  test("sorts a browse by popularity", () => {
    expect(toSearchVariables({}, 1).sort).toEqual([MediaSort.PopularityDesc]);
  });

  test("relevance without a query sorts by popularity", () => {
    expect(toSearchVariables({ sort: "relevance" }, 1).sort).toEqual([
      MediaSort.PopularityDesc,
    ]);
  });

  test("maps the named sorts", () => {
    expect(toSearchVariables({ sort: "trending" }, 1).sort).toEqual([
      MediaSort.TrendingDesc,
    ]);
    expect(toSearchVariables({ sort: "score" }, 1).sort).toEqual([
      MediaSort.ScoreDesc,
    ]);
  });

  test("maps the formats; novels are left out by the query itself", () => {
    expect(toSearchVariables({ format: "manga" }, 1).format).toBe(
      MediaFormat.Manga,
    );
    expect(toSearchVariables({ format: "one-shot" }, 1).format).toBe(
      MediaFormat.OneShot,
    );
    expect(toSearchVariables({}, 1).format).toBeUndefined();
  });

  test("passes the country on its own", () => {
    const v = toSearchVariables({ format: "manga", country: "TW" }, 1);
    expect(v.format).toBe(MediaFormat.Manga);
    expect(v.country).toBe("TW");
  });

  test("a year matches the dates that start with it", () => {
    expect(toSearchVariables({ year: 2025 }, 1).startDateLike).toBe("2025%");
  });

  test("puts each range's bounds one past its ends", () => {
    const v = toSearchVariables(
      {
        years: { min: 2012, max: 2027 },
        chapters: { min: 85, max: 196 },
        volumes: { min: 39, max: 50 },
      },
      1,
    );
    expect(v).toMatchObject({
      startDateGreater: 20119999,
      startDateLesser: 20280000,
      chaptersGreater: 84,
      chaptersLesser: 197,
      volumesGreater: 38,
      volumesLesser: 51,
    });
  });

  test("an open side sends no bound", () => {
    const v = toSearchVariables({ chapters: { min: 1 } }, 1);
    expect(v.chaptersGreater).toBe(0);
    expect(v.chaptersLesser).toBeUndefined();
    expect(v.startDateGreater).toBeUndefined();
  });

  test("maps every sort", () => {
    const sorts = {
      title: MediaSort.TitleRomaji,
      popularity: MediaSort.PopularityDesc,
      score: MediaSort.ScoreDesc,
      trending: MediaSort.TrendingDesc,
      favorites: MediaSort.FavouritesDesc,
      added: MediaSort.IdDesc,
      released: MediaSort.StartDateDesc,
    } as const;
    for (const [sort, key] of Object.entries(sorts))
      expect(
        toSearchVariables({ sort: sort as keyof typeof sorts }, 1).sort,
      ).toEqual([key]);
  });

  test("maps the statuses AniList has", () => {
    expect(toSearchVariables({ status: "not-yet-released" }, 1).status).toBe(
      MediaStatus.NotYetReleased,
    );
    expect(toSearchVariables({ status: "cancelled" }, 1).status).toBe(
      MediaStatus.Cancelled,
    );
  });

  test("maps the status and passes the page", () => {
    const v = toSearchVariables({ status: "releasing" }, 3);
    expect(v.status).toBe(MediaStatus.Releasing);
    expect(v.page).toBe(3);
  });
});

describe("toRouteParams", () => {
  test("round-trips every valid param", () => {
    const raw = {
      q: "solo",
      genre: "Action",
      format: "one-shot",
      sort: "favorites",
      status: "not-yet-released",
      country: "KR",
      year: "2024",
      years: "2012-2020",
      chapters: "85-",
      volumes: "-40",
      recommended: "true",
    };
    expect(toRouteParams(parseSearchParams(raw))).toEqual(raw);
  });

  test("leaves out a param that was cleared", () => {
    expect(toRouteParams({ q: "solo", genre: undefined })).toEqual({
      q: "solo",
    });
  });
});

describe("sortOf", () => {
  test("defaults to relevance with a query and popularity without", () => {
    expect(sortOf({ q: "x" })).toBe("relevance");
    expect(sortOf({})).toBe("popularity");
    expect(sortOf({ sort: "score" })).toBe("score");
  });

  test("defaults to relevance, their own rank, for the recommendations", () => {
    expect(sortOf({ recommended: true })).toBe("relevance");
  });

  test("reads relevance as popularity where results have none", () => {
    expect(sortOf({ sort: "relevance" })).toBe("popularity");
    expect(sortOf({ sort: "relevance", recommended: true })).toBe("relevance");
  });
});

describe("recommended", () => {
  test("is on only for true", () => {
    expect(parseSearchParams({ recommended: "true" })).toEqual({
      recommended: true,
    });
    expect(parseSearchParams({ recommended: "1" })).toEqual({});
  });

  test("turning it on keeps the query and the filters", () => {
    expect(withRecommended({ q: "solo", genre: "Action" }, true)).toEqual({
      q: "solo",
      genre: "Action",
      recommended: true,
    });
  });

  test("turning it off keeps the filters", () => {
    expect(
      withRecommended({ recommended: true, format: "manga" }, false),
    ).toEqual({ recommended: undefined, format: "manga" });
  });

  test("is narrowed by text or a filter, not by a sort", () => {
    expect(narrowsRecommended({ recommended: true })).toBe(false);
    expect(narrowsRecommended({ recommended: true, sort: "score" })).toBe(
      false,
    );
    expect(narrowsRecommended({ recommended: true, q: "shen" })).toBe(true);
    expect(narrowsRecommended({ recommended: true, genre: "Drama" })).toBe(
      true,
    );
  });
});

describe("source", () => {
  test("reads only a known site, and round-trips", () => {
    expect(parseSearchParams({ source: "mangaupdates", q: "x" })).toEqual({
      source: "mangaupdates",
      q: "x",
    });
    expect(parseSearchParams({ source: "elsewhere" })).toEqual({});
    const p = { q: "x", source: "mangaupdates" } as const;
    expect(parseSearchParams(toRouteParams(p))).toEqual(p);
  });

  test("switching keeps the text and drops AniList's filters", () => {
    const anilist = {
      q: "x",
      genre: "Action",
      sort: "score",
      year: 2020,
    } as const;
    expect(withSource(anilist, "mangaupdates")).toEqual({
      q: "x",
      source: "mangaupdates",
    });
    expect(withSource({ q: "x", source: "mangaupdates" }, undefined)).toEqual({
      q: "x",
    });
    expect(toSetParams({ q: "x" }).source).toBeUndefined();
  });

  test("reads the manga a series is picked for", () => {
    expect(parseSearchParams({ q: "x", link: "local:7" }).link).toBe("local:7");
    expect(parseSearchParams({ q: "x", link: "junk" })).toEqual({ q: "x" });
    expect(
      parseSearchParams({ q: "x", link: "mangaupdates:5" }).link,
    ).toBeUndefined();
  });
});

describe("toSetParams", () => {
  test("clears every param it doesn't set", () => {
    expect(toSetParams({ q: "solo" })).toEqual({
      q: "solo",
      genre: undefined,
      format: undefined,
      sort: undefined,
      status: undefined,
      country: undefined,
      year: undefined,
      years: undefined,
      chapters: undefined,
      volumes: undefined,
      recommended: undefined,
      source: undefined,
      link: undefined,
    });
  });
});

describe("the Filters panel", () => {
  const full = {
    q: "solo",
    format: "manga",
    genre: "Action",
    sort: "score",
    status: "releasing",
    country: "JP",
    year: 2026,
    years: { min: 2012 },
    chapters: { max: 9 },
    volumes: { min: 2 },
  } as const;

  test("counts the filters it holds", () => {
    expect(filterCount(full)).toBe(6);
    expect(filterCount({ q: "x", format: "manga" })).toBe(0);
  });

  test("clearing them keeps text, format, genre and sort", () => {
    expect(withoutFilters(full)).toEqual({
      q: "solo",
      format: "manga",
      genre: "Action",
      sort: "score",
    });
  });
});
