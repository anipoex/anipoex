import { NetworkStatus } from "@apollo/client";
import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { MangaThreadsDocument } from "@/features/manga/graphql/manga-threads.generated";
import { usePagePace } from "@/features/manga/hooks/use-page-pace";
import { mangaKey } from "@/features/manga/utils/manga-key";
import {
  mergeThreadPage,
  newThreadHref,
  THREAD_SORTS,
  type ThreadSortKey,
  toThreadSummary,
} from "@/features/manga/utils/threads";
import { session$ } from "@/state/session";
import { settings$ } from "@/state/settings";
import { announce } from "@/utils/announce";

/**
 * Community's Discussions: page 1 once the tab shows, then 20 more each time
 * `loadMore` runs, which the list calls when its end shows.
 */
export function useThreads(mangaId: number, shown: boolean) {
  const sortKey = useValue(settings$.device.threadSort) ?? "latest";
  const [asked, setAsked] = useState(shown);
  if (shown && !asked) setAsked(true);
  // A page of ours in flight: Apollo's `loading` ends before a failed page
  // rejects, and the footer, shown as loading for a moment, would ask again.
  const [paging, setPaging] = useState(false);
  // The sort a page failed for: another sort starts clean.
  const [failedFor, setFailedFor] = useState<ThreadSortKey>();
  const failed = failedFor === sortKey;
  const pace = usePagePace();
  const router = useRouter();
  const signedIn = useValue(() => !!session$.user.get());
  const { data, dataState, loading, error, networkStatus, fetchMore, refetch } =
    useQuery(
      MangaThreadsDocument,
      asked
        ? {
            variables: {
              mediaId: mangaId,
              page: 1,
              sort: THREAD_SORTS[sortKey].sort,
            },
            fetchPolicy: "cache-first",
            // The footer shows the failure, with its retry.
            context: { silent: true },
          }
        : skipToken,
    );
  const page = dataState === "complete" ? data.Page : undefined;
  if (failed && !paging && networkStatus === NetworkStatus.refetch)
    setFailedFor(undefined);

  const threads = page?.threads;
  const items = useMemo(
    () =>
      (threads ?? []).flatMap((thread) =>
        thread ? [toThreadSummary(thread)] : [],
      ),
    [threads],
  );
  const busy = asked && (loading || paging);
  const moreFailed = !busy && (failed || !!error);
  const ended = !!page && !page.pageInfo?.hasNextPage;

  const shownNow = useRef(shown);
  useEffect(() => {
    shownNow.current = shown;
  });
  useEffect(() => {
    if (moreFailed && shownNow.current)
      announce("Couldn't load more discussions");
  }, [moreFailed]);

  const loadMore = () => {
    if (busy || !asked || (ended && !error)) return;
    // A retry is a tap, past the pace.
    if (!moreFailed && !pace.take()) return;
    setFailedFor(undefined);
    setPaging(true);
    const next =
      page && !error
        ? fetchMore({
            variables: { page: (page.pageInfo?.currentPage ?? 1) + 1 },
            updateQuery: mergeThreadPage,
          })
        : refetch();
    next.then(
      () => setPaging(false),
      () => {
        setFailedFor(sortKey);
        setPaging(false);
      },
    );
  };

  return {
    items,
    sortKey,
    setSort: (key: ThreadSortKey) => settings$.device.threadSort.set(key),
    /** Page 1 is in: an empty list means no threads. */
    complete: !!page,
    busy,
    moreFailed,
    ended,
    loadMore,
    /** Paged too fast: the footer's button asks for the next page. */
    paused: pace.paused,
    /** Opens the new thread sheet; none signed out. */
    newThread: signedIn
      ? () => router.push(newThreadHref(mangaKey("anilist", mangaId)))
      : undefined,
  };
}
