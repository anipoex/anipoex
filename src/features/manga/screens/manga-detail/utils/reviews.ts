import type { ApolloCache } from "@apollo/client";
import type { DeepPartial } from "@apollo/client/utilities";
import type { MangaReviewFragment } from "@/features/manga/graphql/manga-fragments.generated";

export interface Review {
  id: number;
  author: string;
  /** The author's score out of 100, when they gave one. */
  score?: number;
  /** "Helpful" votes. */
  votes: number;
  summary: string;
  url: string;
  spoken: string;
}

type Node = DeepPartial<MangaReviewFragment>;

// Apollo hands back an unchanged review as the same object, so its row keeps
// its props and `memo` holds when a page is added.
const made = new WeakMap<Node, Review | null>();

function toReview(review: Node): Review | null {
  if (!review.id || !review.siteUrl) return null;
  const author = review.user?.name ?? "Someone";
  const score = review.score ?? undefined;
  const votes = review.rating ?? 0;
  const summary = review.summary?.trim() ?? "";
  const scored = score === undefined ? "" : `, scored ${score} out of 100`;
  return {
    id: review.id,
    author,
    score,
    votes,
    summary,
    url: review.siteUrl,
    spoken: `${summary}${/[.!?…]$/.test(summary) ? "" : "."} By ${author}${scored}, ${votes} found it helpful`,
  };
}

/** Each review once, in order, skipping any without a link to open. */
export function toReviews(nodes: (Node | null | undefined)[]) {
  const seen = new Set<number>();
  return nodes.flatMap((node): Review[] => {
    if (!node) return [];
    if (!made.has(node)) made.set(node, toReview(node));
    const review = made.get(node);
    if (!review || seen.has(review.id)) return [];
    seen.add(review.id);
    return [review];
  });
}

/** Drops a manga's loaded pages, so the Reviews tab starts again from AniList. */
export function dropReviewPages(cache: ApolloCache, mediaId: number) {
  cache.evict({
    id: cache.identify({ __typename: "Media", id: mediaId }),
    fieldName: "reviews",
    args: { page: 1, perPage: 10, sort: "RATING_DESC" },
  });
}
