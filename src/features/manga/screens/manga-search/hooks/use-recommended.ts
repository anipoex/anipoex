import { useObservable, useValue } from "@legendapp/state/react";
import { useEffect, useMemo } from "react";
import { useReadNext } from "@/features/home/hooks/use-read-next";
import { useMangaSearch } from "@/features/manga/hooks/use-manga-search";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { planningAdds$ } from "@/features/manga/state/planning-adds";
import {
  narrowsRecommended,
  type SearchParams,
  sortOf,
} from "@/features/manga/utils/search-params";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { recommendedList } from "../utils/recommended-list";

// AniList's largest page: one `id_in` request takes them all.
const MAX = 50;

/**
 * Read next's suggestions for the search grid. A filter or a sort sends them
 * to AniList as `id_in` with it; with neither they show as ranked, no request.
 */
export function useRecommended(params: SearchParams, on: boolean) {
  const next = useReadNext({ skip: !on });
  const narrowed = on && narrowsRecommended(params);
  const ids = useMemo(
    () => (next.ids ? next.ids.split(",").slice(0, MAX).map(Number) : []),
    [next.ids],
  );
  const search = useMangaSearch(params, {
    ids,
    skip: !narrowed || !ids.length,
  });
  const results = useValue(search.manga$);

  const byRank = sortOf(params) === "relevance";
  const list = useMemo(
    () =>
      on
        ? recommendedList(
            next.items.slice(0, MAX).map((item) => item.media),
            narrowed ? results : undefined,
            byRank,
          )
        : [],
    [on, narrowed, next.items, results, byRank],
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

  const waiting = next.loading && !next.items.length;
  return {
    manga$,
    loading: waiting || (narrowed && search.loading),
    error: (next.error && !next.items.length) || (narrowed && search.error),
    refetch: () => {
      next.refetch();
      if (narrowed) void search.refetch().catch(() => {});
    },
  };
}
