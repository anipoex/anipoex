import { useObservable } from "@legendapp/state/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { localCatalog } from "@/features/manga/utils/catalog";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { trackerOf } from "@/features/trackers/registry";
import type { TrackerId } from "@/features/trackers/tracker";
import { TrackerBusyError } from "@/features/trackers/utils/request";
import { seriesResults } from "../utils/series-results";

type Failure = "busy" | "failed";

/**
 * The site's series for `query`, a page at a time; nothing without both.
 * `plain` shows each as itself, never as the manga of yours that holds it.
 */
export function useSeriesSearch(
  source: TrackerId | undefined,
  query: string | undefined,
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
    if (!source || !query || (page > 1 && fetching.current)) return;
    fetching.current = true;
    setState((s) => ({ ...s, loading: page === 1, error: undefined }));
    let next = false;
    try {
      const result = await trackerOf(source).search(query, page);
      if (mine !== run.current) return;
      const before = page === 1 ? [] : manga$.peek();
      const found = seriesResults(
        source,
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
      const { name } = trackerOf(source);
      if (page > 1)
        toast.error(
          busy
            ? `${name} is busy. Try again in a minute.`
            : `Couldn't load more from ${name}`,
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
      query: source && query,
      page: 0,
      hasMore: false,
      loading: false,
      error: undefined,
    });
    if (source) void load(1);
  }, [query, source]);

  return {
    manga$,
    // Until the reset's effect runs, the last query's answer is on screen.
    loading: state.loading || (!!source && !!query && state.query !== query),
    error: state.error,
    hasMore: state.hasMore && !state.error,
    loadMore: () => {
      if (state.hasMore && !state.loading) void load(state.page + 1);
    },
    /** Asks again for the page that failed. */
    refetch: () => void load(state.page + 1),
  };
}
