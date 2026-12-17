import { NetworkStatus } from "@apollo/client";
import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MangaCommunityFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaReviewsDocument } from "@/features/manga/graphql/manga-reviews.generated";
import { announce } from "@/utils/announce";
import { mergeReviewPage, toReviews } from "../../../utils/reviews";

// The detail query's `reviews(perPage: 3)`: fewer means there are no more.
const PREVIEW = 3;

/**
 * The Reviews tab, most helpful first: the detail's 3, then a page of 10 each
 * time `loadMore` runs, which the list calls when its end shows.
 */
/** No AniList id (a local manga): no reviews to read. */
export function useReviews(mangaId: number | null, shown: boolean) {
  const preview = useFragment({
    fragment: MangaCommunityFragmentDoc,
    fragmentName: "MangaCommunity",
    from: mangaId == null ? null : { __typename: "Media", id: mangaId },
  });
  const first = preview.data?.reviews?.nodes;
  const [asked, setAsked] = useState(false);
  // A page of ours in flight: Apollo's `loading` ends before a failed page
  // rejects, and the footer, shown as loading for a moment, would ask again.
  const [paging, setPaging] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, loading, error, networkStatus, fetchMore, refetch } = useQuery(
    MangaReviewsDocument,
    asked && mangaId != null
      ? {
          variables: { mediaId: mangaId, page: 1 },
          fetchPolicy: "cache-first",
          // The footer shows the failure, with its retry.
          context: { silent: true },
        }
      : skipToken,
  );
  const pages = data?.Media?.reviews;
  // A refresh (a refetch not ours) starts again from page 1, so a failed page
  // no longer matters.
  if (failed && !paging && networkStatus === NetworkStatus.refetch)
    setFailed(false);

  const items = useMemo(
    () => toReviews([...(first ?? []), ...(pages?.nodes ?? [])]),
    [first, pages?.nodes],
  );
  const busy = asked && (loading || paging);
  const moreFailed = !busy && (failed || !!error);
  const hasMore = asked
    ? !pages || !!pages.pageInfo?.hasNextPage
    : (first?.length ?? 0) >= PREVIEW;

  // A page the list asked for: a refresh's failed page 1 keeps the pages held.
  const pageFailed = !busy && (failed || (!!error && !pages));
  const shownNow = useRef(shown);
  useEffect(() => {
    shownNow.current = shown;
  });
  useEffect(() => {
    if (pageFailed && shownNow.current) announce("Couldn't load more reviews");
  }, [pageFailed]);

  const loadMore = () => {
    // A failed page 1 (a refresh) asks again, whatever the pages it kept say.
    if (busy || (!hasMore && !error)) return;
    setFailed(false);
    if (!asked) return setAsked(true);
    setPaging(true);
    const next =
      pages && !error
        ? fetchMore({
            variables: { page: (pages.pageInfo?.currentPage ?? 1) + 1 },
            updateQuery: mergeReviewPage,
          })
        : refetch();
    next.then(
      () => setPaging(false),
      () => {
        setFailed(true);
        setPaging(false);
      },
    );
  };

  return {
    items,
    /** The detail's fields are in; until then the tab shows its state. */
    complete: preview.complete,
    /** A page is loading; the footer remounts when it ends, so one in view asks again. */
    busy,
    moreFailed,
    ended: !hasMore,
    loadMore,
  };
}
