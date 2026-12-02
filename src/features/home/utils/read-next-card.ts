import { scoreScale } from "@/features/manga/utils/score-scale";
import { MediaRankType, type ScoreFormat } from "@/graphql/types.generated";
import type { Pick } from "./read-next";

/** AniList's own cut-offs, where its score faces change. */
export type ScoreBand = "success" | "warning" | "destructive";

export const scoreBand = (weighted: number): ScoreBand =>
  weighted >= 75 ? "success" : weighted >= 60 ? "warning" : "destructive";

/** "950", "12k", "120k", "1.2M": `Intl`'s compact notation isn't in Hermes. */
export function compactCount(n: number) {
  const short = (value: number, unit: string) =>
    `${value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value)}${unit}`;
  if (n >= 1_000_000) return short(n / 1_000_000, "M");
  if (n >= 1_000) return short(n / 1_000, "k");
  return String(n);
}

/** Only the top 100: further down a rank doesn't help pick. */
export function rankLabel(best: { rank: number; type: MediaRankType } | null) {
  if (!best || best.rank > 100) return undefined;
  return `#${best.rank} ${best.type === MediaRankType.Rated ? "top rated" : "most popular"}`;
}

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
