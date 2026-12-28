import type { SearchParams } from "@/features/manga/utils/search-params";

export interface FiltersSummaryProps {
  params: SearchParams;
  onChange: (next: SearchParams) => void;
}

/**
 * The filters set, in a line over the grid, with Clear. Android and web show
 * removable chips instead.
 * @platform ios
 */
export function FiltersSummary(_: FiltersSummaryProps) {
  return null;
}
