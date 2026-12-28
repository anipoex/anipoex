import { useObservable, useValue } from "@legendapp/state/react";
import { useEffect, useMemo } from "react";
import { useReadNext } from "@/features/home/hooks/use-read-next";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { planningAdds$ } from "@/features/manga/state/planning-adds";
import type { SearchParams } from "@/features/manga/utils/search-params";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { recommendedList } from "../utils/recommended-list";

/**
 * Read next's suggestions for the search grid, narrowed and sorted on the
 * device from the cached details: no request of its own.
 */
export function useRecommended(params: SearchParams, on: boolean) {
  const next = useReadNext({ skip: !on });
  const key = JSON.stringify(params);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is `params`, by value.
  const list = useMemo(
    () =>
      on
        ? recommendedList(
            next.items.map((item) => item.media),
            params,
          )
        : [],
    [on, next.items, key],
  );
  // A string, so a mark on one manga re-renders only when one is shown.
  const hidden = useValue(() =>
    list
      .filter((m) => planningAdds$[m.id].get() || pendingEntries$[m.id].get())
      .map((m) => m.id)
      .join(),
  );
  const manga$ = useObservable<MangaEntry[]>([]);
  useEffect(() => {
    const gone = new Set(hidden.split(",").map(Number));
    manga$.set(list.filter((m) => !gone.has(m.id)));
  }, [list, hidden, manga$]);

  return {
    manga$,
    loading: next.loading && !next.items.length,
    error: false,
    refetch: () => {},
  };
}
