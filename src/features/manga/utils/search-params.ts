import { PARALLEL } from "@/features/trackers/definitions";
import type { TrackerId } from "@/features/trackers/tracker";
import { MediaFormat, MediaSort, MediaStatus } from "@/graphql/types.generated";
import type { MangaSearchQueryVariables } from "../graphql/manga-search.generated";
import { keyParts, type MangaKey, parseMangaKey } from "./manga-key";

const FORMATS = ["manga", "one-shot"] as const;
const SORTS = [
  "relevance",
  "title",
  "popularity",
  "score",
  "trending",
  "favorites",
  "added",
  "released",
] as const;
const STATUSES = [
  "releasing",
  "finished",
  "not-yet-released",
  "hiatus",
  "cancelled",
] as const;
const COUNTRIES = ["JP", "KR", "CN", "TW"] as const;
/** Sites searched besides AniList, which a missing `source` means. */
const SOURCES = PARALLEL.map((site) => site.id);
export const RANGE_KEYS = ["years", "chapters", "volumes"] as const;

export type SearchFormat = (typeof FORMATS)[number];
export type SearchSort = (typeof SORTS)[number];
export type SearchStatus = (typeof STATUSES)[number];
export type SearchCountry = (typeof COUNTRIES)[number];
export type SearchSource = TrackerId;
export type RangeKey = (typeof RANGE_KEYS)[number];
/** Inclusive; a side left out is open. */
export type Range = { min?: number; max?: number };

export type SearchParams = {
  q?: string;
  genre?: string;
  format?: SearchFormat;
  sort?: SearchSort;
  status?: SearchStatus;
  country?: SearchCountry;
  /** Started that year. */
  year?: number;
  years?: Range;
  chapters?: Range;
  volumes?: Range;
  /** Read next's suggestions, the other params narrowing them. */
  recommended?: true;
  /** Searched on another site, by title only. */
  source?: SearchSource;
  /** Picks the series to link this manga to, instead of opening results. */
  link?: MangaKey;
};

/** The ends of each range control, as AniList's: a value at one is open. */
export const RANGE_LIMITS: Record<RangeKey, Required<Range>> = {
  years: { min: 1940, max: new Date().getFullYear() + 1 },
  chapters: { min: 0, max: 500 },
  volumes: { min: 0, max: 50 },
};

type RawParams = Record<string, string | string[] | undefined>;

const SORT_KEYS: Record<SearchSort, MediaSort> = {
  relevance: MediaSort.SearchMatch,
  title: MediaSort.TitleRomaji,
  popularity: MediaSort.PopularityDesc,
  score: MediaSort.ScoreDesc,
  trending: MediaSort.TrendingDesc,
  favorites: MediaSort.FavouritesDesc,
  added: MediaSort.IdDesc,
  released: MediaSort.StartDateDesc,
};

export const STATUS_KEYS: Record<SearchStatus, MediaStatus> = {
  releasing: MediaStatus.Releasing,
  finished: MediaStatus.Finished,
  "not-yet-released": MediaStatus.NotYetReleased,
  hiatus: MediaStatus.Hiatus,
  cancelled: MediaStatus.Cancelled,
};

export const FORMAT_KEYS: Record<SearchFormat, MediaFormat> = {
  manga: MediaFormat.Manga,
  "one-shot": MediaFormat.OneShot,
};

// Older links named Korean and Chinese manga as formats.
const LEGACY_FORMAT_COUNTRY: Record<string, SearchCountry> = {
  manhwa: "KR",
  manhua: "CN",
};

const first = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

const oneOf = <T extends string>(list: readonly T[], v: string | undefined) =>
  list.find((x) => x === v);

/** `"85-196"`, `"85-"` or `"-196"`, inside the control's limits. */
export function parseRange(
  key: RangeKey,
  raw: string | undefined,
): Range | undefined {
  const match = raw?.match(/^(\d*)-(\d*)$/);
  if (!match) return undefined;
  const read = (s: string) => (s ? Number(s) : undefined);
  let [min, max] = [read(match[1]), read(match[2])];
  if (min != null && max != null && min > max) [min, max] = [max, min];
  return normalizeRange(key, { min, max });
}

/** Drops a side at or past its limit, and the range when both go. */
export function normalizeRange(key: RangeKey, range: Range | undefined) {
  const limits = RANGE_LIMITS[key];
  const min =
    range?.min != null && range.min > limits.min ? range.min : undefined;
  const max =
    range?.max != null && range.max < limits.max ? range.max : undefined;
  return min == null && max == null ? undefined : { min, max };
}

export const formatRange = ({ min, max }: Range) => `${min ?? ""}-${max ?? ""}`;

/** One tracked from another site is its own link. */
function linkable(raw: string | undefined) {
  const key = raw && parseMangaKey(raw);
  if (!key || !["anilist", "local"].includes(keyParts(key).source))
    return undefined;
  return key;
}

/** The URL's params, without any value AniList wouldn't take. */
export function parseSearchParams(raw: RawParams): SearchParams {
  const year = Number(first(raw.year));
  const format = first(raw.format);
  const params: SearchParams = {
    q: first(raw.q),
    genre: first(raw.genre),
    format: oneOf(FORMATS, format),
    sort: oneOf(SORTS, first(raw.sort)),
    status: oneOf(STATUSES, first(raw.status)),
    country:
      oneOf(COUNTRIES, first(raw.country)) ??
      (format ? LEGACY_FORMAT_COUNTRY[format] : undefined),
    year:
      Number.isInteger(year) && year >= 1000 && year <= 9999 ? year : undefined,
    years: parseRange("years", first(raw.years)),
    chapters: parseRange("chapters", first(raw.chapters)),
    volumes: parseRange("volumes", first(raw.volumes)),
    recommended: first(raw.recommended) === "true" || undefined,
    source: oneOf(SOURCES, first(raw.source)),
    link: linkable(first(raw.link)),
  };
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined),
  );
}

/** Whether results have a relevance: a query's match, or For you's own rank. */
export const hasRelevance = (p: SearchParams) => !!(p.q || p.recommended);

/** The sort in effect: the picked one, else relevance where there is one. */
export function sortOf(p: SearchParams): SearchSort {
  if (p.sort === "relevance" && !hasRelevance(p)) return "popularity";
  return p.sort ?? (hasRelevance(p) ? "relevance" : "popularity");
}

/** Whether text or a filter narrows the recommendations; a sort only orders. */
export function narrowsRecommended(p: SearchParams) {
  const { recommended: _, sort: __, ...narrowing } = p;
  return Object.values(narrowing).some((v) => v !== undefined);
}

/** How many of the Filters panel's are set (status to volumes). */
export const filterCount = (p: SearchParams) =>
  [p.status, p.country, p.year, p.years, p.chapters, p.volumes].filter(
    (v) => v !== undefined,
  ).length;

// AniList's `_greater` and `_lesser` leave the bound out: one past each end.
const above = (n: number | undefined) => (n == null ? undefined : n - 1);
const below = (n: number | undefined) => (n == null ? undefined : n + 1);
// Dates are FuzzyDateInt, YYYYMMDD, with 00 for an unknown month or day.
const yearStart = (y: number | undefined) =>
  y == null ? undefined : y * 10000 - 1;
const yearEnd = (y: number | undefined) =>
  y == null ? undefined : (y + 1) * 10000;

export function toSearchVariables(
  p: SearchParams,
  page: number,
): MangaSearchQueryVariables {
  return {
    page,
    search: p.q,
    genre: p.genre,
    format: p.format && FORMAT_KEYS[p.format],
    country: p.country,
    status: p.status && STATUS_KEYS[p.status],
    // AniList matches against the text: For you ranks in memory instead.
    sort: [
      SORT_KEYS[sortOf(p) === "relevance" && !p.q ? "popularity" : sortOf(p)],
    ],
    startDateLike: p.year ? `${p.year}%` : undefined,
    startDateGreater: yearStart(p.years?.min),
    startDateLesser: yearEnd(p.years?.max),
    chaptersGreater: above(p.chapters?.min),
    chaptersLesser: below(p.chapters?.max),
    volumesGreater: above(p.volumes?.min),
    volumesLesser: below(p.volumes?.max),
  };
}

/** For `router.push` and `router.setParams`. */
export const toRouteParams = (p: SearchParams): Record<string, string> =>
  Object.fromEntries(
    Object.entries(p).flatMap(([k, v]) =>
      v === undefined
        ? []
        : [[k, typeof v === "object" ? formatRange(v) : String(v)]],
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
  years: undefined,
  chapters: undefined,
  volumes: undefined,
  recommended: undefined,
  source: undefined,
  link: undefined,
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

/** The search field's prompt; none keeps the header's own. */
export const placeholderOf = (p: SearchParams) =>
  p.recommended
    ? "Search recommendations"
    : p.source
      ? `Search ${PARALLEL.find((site) => site.id === p.source)?.name}`
      : undefined;

/** Another site keeps only the text: AniList's filters mean nothing there. */
export const withSource = (
  { q }: SearchParams,
  source: SearchSource | undefined,
): SearchParams => (source ? { q, source } : { q });

/** The Filters panel's values cleared; text, format, genre and sort stay. */
export const withoutFilters = ({
  status: _s,
  country: _c,
  year: _y,
  years: _ys,
  chapters: _ch,
  volumes: _v,
  ...rest
}: SearchParams): SearchParams => rest;
