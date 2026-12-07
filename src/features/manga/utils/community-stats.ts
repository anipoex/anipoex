import type { SemanticColor } from "@/components/ui/colors";
import { MediaRankType } from "@/graphql/types.generated";
import type { MangaStatsFragment } from "../graphql/manga-fragments.generated";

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

/** The best all-time rank, rated before popular on a tie ("#12 top rated"). */
export function bestRanking(rankings?: MangaStatsFragment["rankings"]) {
  let best: NonNullable<NonNullable<typeof rankings>[number]> | undefined;
  for (const rank of rankings ?? []) {
    if (!rank?.allTime) continue;
    if (
      !best ||
      rank.rank < best.rank ||
      (rank.rank === best.rank && rank.type === MediaRankType.Rated)
    )
      best = rank;
  }
  return best ? { rank: best.rank, type: best.type } : null;
}

type Ranking = ReturnType<typeof bestRanking>;

/** "338k" as a screen reader should say it. */
export const spokenCount = (compact: string) =>
  compact.replace(/k$/, " thousand").replace(/M$/, " million");

export const rankKind = (type: MediaRankType) =>
  type === MediaRankType.Rated ? "top rated" : "most popular";

/** Only the top 100: further down a rank doesn't help pick. */
export const top100 = (best: Ranking) =>
  best && best.rank <= 100 ? best : null;

export function rankLabel(best: Ranking) {
  const top = top100(best);
  return top ? `#${top.rank} ${rankKind(top.type)}` : undefined;
}

/** The three badges a cover shows in community mode, and what they say. */
export interface CommunityBadges {
  /** "#12" and which ranking, only in the top 100. */
  rank?: { label: string; type: MediaRankType };
  /** The score pill: its band, grey with "–" when AniList has none. */
  score: { color: SemanticColor; label: string };
  /** "338k". */
  members?: string;
  spoken: string;
}

/** `compact` (a 4-column grid) drops the score's "%" to fit beside the rank. */
export function communityBadges(
  stats: Partial<
    Pick<MangaStatsFragment, "weightedScore" | "popularity" | "rankings">
  >,
  compact = false,
): CommunityBadges {
  const top = top100(bestRanking(stats.rankings));
  const score = stats.weightedScore;
  const members = stats.popularity ? compactCount(stats.popularity) : undefined;
  return {
    rank: top ? { label: `#${top.rank}`, type: top.type } : undefined,
    score:
      score == null
        ? { color: "secondary", label: "–" }
        : {
            color: scoreBand(score),
            label: compact ? `${score}` : `${score}%`,
          },
    members,
    spoken: [
      top && `number ${top.rank} ${rankKind(top.type)}`,
      score == null ? "no score" : `score ${score} percent`,
      members && `${spokenCount(members)} members`,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

/** A pill's width on a platform: its padding, one digit, its icon. */
export interface PillMetrics {
  padding: number;
  char: number;
  icon: number;
  /** Space between the cover's edge and a corner badge, on each side. */
  inset: number;
}

/** Whether the rank still fits beside the score, each with its icon. */
export function rankFits(
  width: number,
  rank: string,
  score: string,
  { padding, char, icon, inset }: PillMetrics,
) {
  const pill = (text: string) => padding + text.length * char;
  return pill(rank) + pill(score) + icon * 2 + 4 <= width - inset * 2;
}
