import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useMemo, useState } from "react";
import { MangaCommunityFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaReviewsDocument } from "@/features/manga/graphql/manga-reviews.generated";
import { toReviews } from "../../../utils/reviews";

// The detail query's `reviews(perPage: 3)`: fewer means there are no more.
const PREVIEW = 3;

/**
 * The Reviews tab, most helpful first: the detail's 3, then a page of 10 each
 * time `loadMore` runs, which the list calls when its end shows.
 */
export function useReviews(mangaId: number) {
  const preview = useFragment({
    fragment: MangaCommunityFragmentDoc,
    fragmentName: "MangaCommunity",
    from: { __typename: "Media", id: mangaId },
  });
  const first = preview.data?.reviews?.nodes;
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, loading, error, fetchMore, refetch } = useQuery(
    MangaReviewsDocument,
    asked
      ? {
          variables: { mediaId: mangaId, page: 1 },
          fetchPolicy: "cache-first",
          notifyOnNetworkStatusChange: true,
          // The footer shows the failure, with its retry.
          context: { silent: true },
        }
      : skipToken,
  );
  const pages = data?.Page;

  const items = useMemo(
    () => toReviews([...(first ?? []), ...(pages?.reviews ?? [])]),
    [first, pages?.reviews],
  );
  const busy = asked && loading;
  const hasMore = asked
    ? !pages || !!pages.pageInfo?.hasNextPage
    : (first?.length ?? 0) >= PREVIEW;

  const loadMore = () => {
    if (!hasMore || busy) return;
    setFailed(false);
    if (!asked) setAsked(true);
    else if (!pages) refetch().catch(() => setFailed(true));
    else
      fetchMore({
        variables: { page: (pages.pageInfo?.currentPage ?? 1) + 1 },
        updateQuery: (prev, { fetchMoreResult }) => {
          const more = fetchMoreResult.Page;
          if (!more) return prev;
          return {
            ...fetchMoreResult,
            Page: {
              ...more,
              // toReviews drops a review a shifted page repeats.
              reviews: [...(prev.Page?.reviews ?? []), ...(more.reviews ?? [])],
            },
          };
        },
      }).catch(() => setFailed(true));
  };

  return {
    items,
    /** The detail's fields are in; until then the tab shows its state. */
    complete: preview.complete,
    /** A page is loading; the footer remounts when it ends, so one in view asks again. */
    busy,
    moreFailed: !busy && (failed || !!error),
    ended: !hasMore,
    loadMore,
  };
}
