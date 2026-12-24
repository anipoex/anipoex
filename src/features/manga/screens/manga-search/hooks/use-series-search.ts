import { useObservable } from "@legendapp/state/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { localCatalog } from "@/features/manga/utils/catalog";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { searchSeries } from "@/features/trackers/mangaupdates/mangaupdates";
import { TrackerBusyError } from "@/features/trackers/utils/request";
import { seriesResults } from "../utils/series-results";

type Failure = "busy" | "failed";

/**
 * MangaUpdates' series for `query`, a page at a time; nothing without one.
 * `plain` shows each as itself, never as the manga of yours that holds it.
 */
export function useSeriesSearch(
  query: string | undefined,
  skip: boolean,
  plain = false,
) {
  const manga$ = useObservable<MangaEntry[]>([]);
  const [state, setState] = useState({
    /** The query this state answers; another one is loading. */
    query: undefined as string | undefined,
    page: 0,
    hasMore: false,
    loading: false,
    error: undefined as Failure | undefined,
  });
  // Each search's answers drop once a newer one started.
  const run = useRef(0);
  const fetching = useRef(false);

  const load = async (page: number) => {
    const mine = page === 1 ? ++run.current : run.current;
    if (!query || (page > 1 && fetching.current)) return;
    fetching.current = true;
    setState((s) => ({ ...s, loading: page === 1, error: undefined }));
    let next = false;
    try {
      const result = await searchSeries(query, page);
      if (mine !== run.current) return;
      const before = page === 1 ? [] : manga$.peek();
      const found = seriesResults(
        result.series,
        (key) => (plain ? undefined : localCatalog.holder(key)?.media),
        new Set(before.flatMap((m) => m.key ?? [])),
      );
      manga$.set([...before, ...found]);
      // A page of repeats leaves the footer in view, so it never fires again.
      next = page > 1 && !found.length && result.hasNextPage;
      setState({
        query,
        page,
        hasMore: result.hasNextPage,
        loading: false,
        error: undefined,
      });
    } catch (error) {
      if (mine !== run.current) return;
      const busy = error instanceof TrackerBusyError;
      setState((s) => ({
        ...s,
        query,
        loading: false,
        error: busy ? "busy" : "failed",
      }));
      // With results on screen the empty state, and its Retry, doesn't show.
      if (page > 1)
        toast.error(
          busy
            ? "MangaUpdates is busy. Try again in a minute."
            : "Couldn't load more from MangaUpdates",
          { action: { label: "Retry", onAction: () => void load(page) } },
        );
    } finally {
      if (mine === run.current) fetching.current = false;
    }
    if (next) void load(page + 1);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new query or source starts over.
  useEffect(() => {
    manga$.set([]);
    run.current += 1;
    fetching.current = false;
    setState({
      query: skip ? undefined : query,
      page: 0,
      hasMore: false,
      loading: false,
      error: undefined,
    });
    if (!skip) void load(1);
  }, [query, skip]);

  return {
    manga$,
    // Until the reset's effect runs, the last query's answer is on screen.
    loading: state.loading || (!skip && !!query && state.query !== query),
    error: state.error,
    hasMore: state.hasMore && !state.error,
    loadMore: () => {
      if (state.hasMore && !state.loading) void load(state.page + 1);
    },
    /** Asks again for the page that failed. */
    refetch: () => void load(state.page + 1),
  };
}
