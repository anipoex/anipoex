import type { DeepPartial } from "@apollo/client/utilities";
import type { MangaReviewFragment } from "@/features/manga/graphql/manga-fragments.generated";

export interface Review {
  id: number;
  author: string;
  /** The author's score out of 100. */
  score: number;
  /** "Helpful" votes. */
  votes: number;
  summary: string;
  url: string;
  spoken: string;
}

/** Each review once, in order, skipping any without a link to open. */
export function toReviews(
  nodes: (DeepPartial<MangaReviewFragment> | null | undefined)[],
) {
  const seen = new Set<number>();
  return nodes.flatMap((review): Review[] => {
    if (!review?.id || !review.siteUrl || seen.has(review.id)) return [];
    seen.add(review.id);
    const author = review.user?.name ?? "Someone";
    const score = review.score ?? 0;
    const votes = review.rating ?? 0;
    const summary = review.summary?.trim() ?? "";
    return [
      {
        id: review.id,
        author,
        score,
        votes,
        summary,
        url: review.siteUrl,
        spoken: `${summary}${/[.!?…]$/.test(summary) ? "" : "."} By ${author}, scored ${score} out of 100, ${votes} found it helpful`,
      },
    ];
  });
}
