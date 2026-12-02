import { MediaFormat, MediaSort, MediaStatus } from "@/graphql/types.generated";
import type { MangaSearchQueryVariables } from "../graphql/manga-search.generated";

const FORMATS = ["manga", "manhwa", "manhua", "one-shot"] as const;
const SORTS = ["relevance", "trending", "popularity", "score"] as const;
const STATUSES = ["releasing", "finished", "hiatus"] as const;
const COUNTRIES = ["JP", "KR", "CN"] as const;

export type SearchFormat = (typeof FORMATS)[number];
export type SearchSort = (typeof SORTS)[number];
export type SearchStatus = (typeof STATUSES)[number];

export type SearchParams = {
  q?: string;
  genre?: string;
  format?: SearchFormat;
  sort?: SearchSort;
  status?: SearchStatus;
  country?: (typeof COUNTRIES)[number];
  year?: number;
  /** Read next's suggestions, the other params narrowing them. */
  recommended?: true;
};

type RawParams = Record<string, string | string[] | undefined>;

const SORT_KEYS: Record<SearchSort, MediaSort> = {
  relevance: MediaSort.SearchMatch,
  trending: MediaSort.TrendingDesc,
  popularity: MediaSort.PopularityDesc,
  score: MediaSort.ScoreDesc,
};

const STATUS_KEYS: Record<SearchStatus, MediaStatus> = {
  releasing: MediaStatus.Releasing,
  finished: MediaStatus.Finished,
  hiatus: MediaStatus.Hiatus,
};

// AniList has no manhwa format: it's a manga from Korea, and so on.
const FORMAT_KEYS: Record<
  SearchFormat,
  { format: MediaFormat; country?: string }
> = {
  manga: { format: MediaFormat.Manga, country: "JP" },
  manhwa: { format: MediaFormat.Manga, country: "KR" },
  manhua: { format: MediaFormat.Manga, country: "CN" },
  "one-shot": { format: MediaFormat.OneShot },
};

const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

const oneOf = <T extends string>(list: readonly T[], v: string | undefined) =>
  list.find((x) => x === v);

/** The URL's params, without any value AniList wouldn't take. */
export function parseSearchParams(raw: RawParams): SearchParams {
  const year = Number(first(raw.year));
  const params: SearchParams = {
    q: first(raw.q),
    genre: first(raw.genre),
    format: oneOf(FORMATS, first(raw.format)),
    sort: oneOf(SORTS, first(raw.sort)),
    status: oneOf(STATUSES, first(raw.status)),
    country: oneOf(COUNTRIES, first(raw.country)),
    year:
      Number.isInteger(year) && year >= 1000 && year <= 9999 ? year : undefined,
    recommended: first(raw.recommended) === "true" || undefined,
  };
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined),
  );
}

export const hasSearch = (p: SearchParams) => Object.keys(p).length > 0;

/**
 * The sort AniList gets: the picked one, else by match for a query. For the
 * recommendations, relevance is their own ranking.
 */
export const sortOf = (p: SearchParams): SearchSort =>
  p.sort ?? (p.q || p.recommended ? "relevance" : "popularity");

/** Whether the recommendations need AniList: a filter, or a sort of its own. */
export function narrowsRecommended(p: SearchParams) {
  const { recommended: _, sort: __, ...filters } = p;
  return (
    Object.values(filters).some((v) => v !== undefined) ||
    sortOf(p) !== "relevance"
  );
}

/** `ids` narrows the search to those manga, in one page: 50 at most. */
export function toSearchVariables(
  p: SearchParams,
  page: number,
  ids?: number[],
): MangaSearchQueryVariables {
  const format = p.format && FORMAT_KEYS[p.format];
  return {
    page,
    ...(ids && { ids, perPage: ids.length }),
    search: p.q,
    genre: p.genre,
    format: format?.format,
    country: format ? format.country : p.country,
    status: p.status && STATUS_KEYS[p.status],
    // AniList matches against the text: with none, it can't rank by it.
    sort: [
      SORT_KEYS[sortOf(p) === "relevance" && !p.q ? "popularity" : sortOf(p)],
    ],
    startDateGreater: p.year && p.year * 10000,
  };
}

/** For `router.push` and `router.setParams`. */
export const toRouteParams = (p: SearchParams): Record<string, string> =>
  Object.fromEntries(
    Object.entries(p).flatMap(([k, v]) =>
      v === undefined ? [] : [[k, String(v)]],
    ),
  );

/** For `router.setParams`, which keeps any param it isn't given. */
export const toSetParams = (
  p: SearchParams,
): Record<keyof SearchParams, string | undefined> => ({
  q: undefined,
  genre: undefined,
  format: undefined,
  sort: undefined,
  status: undefined,
  country: undefined,
  year: undefined,
  recommended: undefined,
  ...toRouteParams(p),
});

/** Text and filters stay either way: they narrow the suggestions too. */
export const withRecommended = (
  p: SearchParams,
  on: boolean,
): SearchParams => ({
  ...p,
  recommended: on || undefined,
});
