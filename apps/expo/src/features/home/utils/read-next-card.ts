import { scoreScale } from "@/features/manga/utils/score-scale";
import type { ScoreFormat } from "@/graphql/types.generated";
import type { Pick } from "./read-next";

/** Why it's suggested: the user's score of the pick when it has one. */
export function becauseLabel(
  because: Pick,
  votes: number,
  format: ScoreFormat | null | undefined,
) {
  const score = because.score && scoreScale(format).format(because.score);
  // "an 8", "an 80", "an 11", "an 18": said with a vowel sound.
  const article = score && /^(8|1[18](?!\d))/.test(score) ? "an" : "a";
  const why = score
    ? `You gave ${because.title} ${article} ${score}`
    : `Because you read ${because.title}`;
  return `${why} · ${votes} agree`;
}

/** What a screen reader says for the card; the button says its own. */
export const cardLabel = (
  title: string,
  {
    why,
    score,
    members,
    rank,
  }: { why: string; score?: number; members?: string; rank?: string },
) =>
  [title, score != null && `score ${score} percent`, members, rank, why]
    .filter(Boolean)
    .join(", ");
