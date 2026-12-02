import { useEffect, useMemo, useRef } from "react";
import type { MenuItem } from "@/components/ui/menu";
import {
  hasRelevance,
  type SearchParams,
  sortOf,
} from "@/features/manga/utils/search-params";
import { sortOptions } from "../utils";

/**
 * The sort menu's items, rebuilt only when the sort or its options change: a
 * chip tap brings new params, and new items re-rendered every menu row.
 */
export function useSortMenuItems(
  params: SearchParams,
  onChange: (next: SearchParams) => void,
): MenuItem[] {
  const latest = useRef({ params, onChange });
  useEffect(() => {
    latest.current = { params, onChange };
  });
  const sort = sortOf(params);
  const relevance = hasRelevance(params);

  return useMemo(
    () =>
      sortOptions(relevance).map(({ value, label }) => ({
        label,
        checked: value === sort,
        onPress: () =>
          latest.current.onChange({ ...latest.current.params, sort: value }),
      })),
    [sort, relevance],
  );
}
