import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useEffect, useMemo, useState } from "react";
import { MangaCommunityFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaReviewsDocument } from "@/features/manga/graphql/manga-reviews.generated";
import { announce } from "@/utils/announce";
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
  // A page of ours in flight: Apollo's `loading` ends before a failed page
  // rejects, and the footer, shown as loading for a moment, would ask again.
  const [paging, setPaging] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, loading, error, fetchMore, refetch } = useQuery(
    MangaReviewsDocument,
    asked
      ? {
          variables: { mediaId: mangaId, page: 1 },
          fetchPolicy: "cache-first",
          // The footer shows the failure, with its retry.
          context: { silent: true },
        }
      : skipToken,
  );
  const pages = data?.Media?.reviews;

  const items = useMemo(
    () => toReviews([...(first ?? []), ...(pages?.nodes ?? [])]),
    [first, pages?.nodes],
  );
  const busy = asked && (loading || paging);
  const moreFailed = !busy && (failed || !!error);
  const hasMore = asked
    ? !pages || !!pages.pageInfo?.hasNextPage
    : (first?.length ?? 0) >= PREVIEW;

  useEffect(() => {
    if (moreFailed) announce("Couldn't load more reviews");
  }, [moreFailed]);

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
            updateQuery: (prev, { fetchMoreResult }) => {
              const more = fetchMoreResult.Media?.reviews;
              const held = prev.Media?.reviews;
              if (!more || !prev.Media || !held) return prev;
              return {
                ...prev,
                Media: {
                  ...prev.Media,
                  reviews: {
                    ...more,
                    // toReviews drops a review a shifted page repeats.
                    nodes: [...(held.nodes ?? []), ...(more.nodes ?? [])],
                  },
                },
              };
            },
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
