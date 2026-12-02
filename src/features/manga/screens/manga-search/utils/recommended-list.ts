import {
  type Range,
  type SearchParams,
  type SearchSort,
  sortOf,
  toSearchVariables,
} from "@/features/manga/utils/search-params";
import { normalizeTitle } from "@/features/manga/utils/source-match";
import type { MediaFormat, MediaStatus } from "@/graphql/types.generated";

interface Titled {
  title?: {
    userPreferred?: string | null;
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  } | null;
  synonyms?: (string | null)[] | null;
}

/**
 * Whether any of its titles holds `query`, ignoring case, accents and
 * punctuation: a substring, where AniList's search can miss one word.
 */
export function titleMatches(manga: Titled, query: string) {
  const q = normalizeTitle(query);
  if (!q) return true;
  const { title, synonyms } = manga;
  return [
    title?.userPreferred,
    title?.romaji,
    title?.english,
    title?.native,
    ...(synonyms ?? []),
  ].some((t) => t && normalizeTitle(t).includes(q));
}

interface Suggestion extends Titled {
  id: number;
  genres?: (string | null)[] | null;
  status?: MediaStatus | null;
  format?: MediaFormat | null;
  countryOfOrigin?: unknown;
  startDate?: {
    year?: number | null;
    month?: number | null;
    day?: number | null;
  } | null;
  chapters?: number | null;
  volumes?: number | null;
  trending?: number | null;
  popularity?: number | null;
  favourites?: number | null;
  weightedScore?: number | null;
}

/** Inside `range`; AniList leaves out a manga without the value too. */
const inRange = (value: number | null | undefined, range: Range | undefined) =>
  !range ||
  (value != null &&
    (range.min == null || value >= range.min) &&
    (range.max == null || value <= range.max));

// FuzzyDateInt, as AniList sorts release dates: an unknown part is 0.
const dateOf = ({ startDate: d }: Suggestion) =>
  d?.year ? d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0) : null;

const byTitle = (a: Suggestion, b: Suggestion) =>
  (a.title?.romaji ?? a.title?.userPreferred ?? "").localeCompare(
    b.title?.romaji ?? b.title?.userPreferred ?? "",
  );

const SORT_FIELD: Record<
  Exclude<SearchSort, "relevance" | "title">,
  (m: Suggestion) => number | null | undefined
> = {
  popularity: (m) => m.popularity,
  // The score the card shows; AniList's own sort reads `averageScore`.
  score: (m) => m.weightedScore,
  trending: (m) => m.trending,
  favorites: (m) => m.favourites,
  added: (m) => m.id,
  released: dateOf,
};

/**
 * Read next's suggestions, `ranked` in its order, narrowed and sorted as
 * `params` would narrow and sort AniList's search, on the device. Relevance
 * keeps the ranking; a tie in a sort too. Title goes A to Z, the rest
 * highest first, a missing value last.
 */
export function recommendedList<T extends Suggestion>(
  ranked: T[],
  params: SearchParams,
): T[] {
  const { genre, format, country, status } = toSearchVariables(params, 1);
  const { year, years, chapters, volumes, q } = params;
  const shown = ranked.filter(
    (m) =>
      (!genre || !!m.genres?.includes(genre)) &&
      (!format || m.format === format) &&
      (!country || m.countryOfOrigin === country) &&
      (!status || m.status === status) &&
      (!year || m.startDate?.year === year) &&
      inRange(m.startDate?.year, years) &&
      inRange(m.chapters, chapters) &&
      inRange(m.volumes, volumes) &&
      (!q || titleMatches(m, q)),
  );
  const sort = sortOf(params);
  if (sort === "relevance") return shown;
  if (sort === "title") return shown.sort(byTitle);
  const value = SORT_FIELD[sort];
  return shown.sort((a, b) => (value(b) ?? -1) - (value(a) ?? -1));
}
