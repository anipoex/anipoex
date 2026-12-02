import type {
  RangeKey,
  SearchCountry,
  SearchFormat,
  SearchSort,
  SearchStatus,
} from "@/features/manga/utils/search-params";

export const RECOMMENDED_LABEL = "For you";

/** "All" has no value: it clears the format. Novels are never listed. */
export const FORMAT_OPTIONS: { value?: SearchFormat; label: string }[] = [
  { label: "All" },
  { value: "manga", label: "Manga" },
  { value: "one-shot", label: "One-shot" },
];

/** AniList's order. */
export const SORT_OPTIONS: { value: SearchSort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "title", label: "Title" },
  { value: "popularity", label: "Popularity" },
  { value: "score", label: "Weighted Score" },
  { value: "trending", label: "Trending" },
  { value: "favorites", label: "Favorites" },
  { value: "added", label: "Date Added" },
  { value: "released", label: "Release Date" },
];

export const STATUS_OPTIONS: { value: SearchStatus; label: string }[] = [
  { value: "releasing", label: "Releasing" },
  { value: "finished", label: "Finished" },
  { value: "not-yet-released", label: "Not Yet Released" },
  { value: "hiatus", label: "Hiatus" },
  { value: "cancelled", label: "Cancelled" },
];

export const COUNTRY_OPTIONS: {
  value: SearchCountry;
  label: string;
  short: string;
}[] = [
  { value: "JP", label: "Japan", short: "JP" },
  { value: "KR", label: "South Korea", short: "KR" },
  { value: "CN", label: "China", short: "CN" },
  { value: "TW", label: "Taiwan", short: "TW" },
];

export const RANGE_LABELS: Record<RangeKey, string> = {
  years: "Year range",
  chapters: "Chapters",
  volumes: "Volumes",
};

export const ANY = "Any";
