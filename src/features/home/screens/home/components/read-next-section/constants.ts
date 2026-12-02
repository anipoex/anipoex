import type { SearchParams } from "@/features/manga/utils/search-params";

/** See all: the search with its For you filter on. */
export const RECOMMENDED: SearchParams = { recommended: true };

/**
 * Read next with no picks: this year's best, and See all with those filters.
 * Worked out when used: an app left open over New Year keeps the new year.
 */
export function topRated() {
  const year = new Date().getFullYear();
  const params: SearchParams = { format: "manga", sort: "score", year };
  return { params, why: `Top rated in ${year}` };
}

/** Under the fallback when signed in: picks come from what you read. */
export const TOP_RATED_NOTE = "Open a manga you read to get picks for you";
