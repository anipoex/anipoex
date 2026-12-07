import type { DeepPartial } from "@apollo/client/utilities";
import type { SemanticColor } from "@/components/ui/colors";
import { MANGA_STATUSES } from "@/features/manga/constants";
import type { MangaCommunityFragment } from "@/features/manga/graphql/manga-fragments.generated";
import {
  bestRanking,
  compactCount,
  rankKind,
  type ScoreBand,
  scoreBand,
  spokenCount,
  top100,
} from "@/features/manga/utils/community-stats";
import { MediaListStatus } from "@/graphql/types.generated";

type BarColor = Exclude<SemanticColor, "secondary">;

/** The bar's order and colors, from reading to dropped. */
const BAR: [MediaListStatus, BarColor][] = [
  [MediaListStatus.Current, "primary"],
  [MediaListStatus.Completed, "success"],
  [MediaListStatus.Planning, "info"],
  [MediaListStatus.Paused, "warning"],
  [MediaListStatus.Dropped, "destructive"],
];

export interface CommunityStat {
  value: string;
  label: string;
  /** The weighted score's color. */
  band?: ScoreBand;
  spoken: string;
}

export interface CommunitySlice {
  status: MediaListStatus;
  label: string;
  color: BarColor;
  /** Share of the bar, 0–100, for its width. */
  share: number;
  /** Rounded, for the legend: "34%". */
  percent: string;
}

export interface CommunityReview {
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

/** What the detail's Community tab shows, from its fragment. */
export function toCommunity(
  media: DeepPartial<MangaCommunityFragment> | undefined,
) {
  const stats: CommunityStat[] = [];
  const score = media?.weightedScore;
  if (score != null)
    stats.push({
      value: `${score}%`,
      label: "weighted score",
      band: scoreBand(score),
      spoken: `weighted score ${score} percent`,
    });
  const counts: [number | null | undefined, string][] = [
    [media?.popularity, "members"],
    [media?.favourites, "favourites"],
  ];
  for (const [count, label] of counts) {
    if (!count) continue;
    const value = compactCount(count);
    stats.push({ value, label, spoken: `${spokenCount(value)} ${label}` });
  }
  const best = top100(
    bestRanking(media?.rankings as MangaCommunityFragment["rankings"]),
  );
  if (best)
    stats.push({
      value: `#${best.rank}`,
      label: rankKind(best.type),
      spoken: `number ${best.rank} ${rankKind(best.type)}`,
    });

  const amounts = new Map(
    (media?.stats?.statusDistribution ?? []).map((entry) => [
      entry?.status,
      entry?.amount ?? 0,
    ]),
  );
  const total = BAR.reduce(
    (sum, [status]) => sum + (amounts.get(status) ?? 0),
    0,
  );
  const shares = BAR.flatMap(([status, color]) => {
    const amount = amounts.get(status) ?? 0;
    return total && amount
      ? [{ status, color, share: (amount / total) * 100 }]
      : [];
  });
  const rounded = roundTo100(shares.map((slice) => slice.share));
  const distribution: CommunitySlice[] = shares.map((slice, i) => ({
    ...slice,
    label: MANGA_STATUSES[slice.status],
    percent: rounded[i] ? `${rounded[i]}%` : "<1%",
  }));

  const reviews = (media?.reviews?.nodes ?? []).flatMap(
    (review): CommunityReview[] => {
      if (!review?.id || !review.siteUrl) return [];
      const author = review.user?.name ?? "Someone";
      const score = review.score ?? 0;
      const votes = review.rating ?? 0;
      const summary = review.summary ?? "";
      return [
        {
          id: review.id,
          author,
          score,
          votes,
          summary,
          url: review.siteUrl,
          spoken: `${author}, scored ${score} out of 100, ${votes} found it helpful. ${summary}`,
        },
      ];
    },
  );

  return {
    stats,
    distribution,
    distributionLabel: distribution
      .map(({ label, percent }) => `${label} ${percent}`)
      .join(", "),
    reviews,
  };
}

/** The manga's threads on AniList's forum. */
export const forumUrl = (id: number) =>
  `https://anilist.co/forum/recent?media=${id}`;

/** Whole percentages that add up to 100: the largest remainders round up. */
export function roundTo100(shares: number[]) {
  const floors = shares.map(Math.floor);
  let left = 100 - floors.reduce((sum, n) => sum + n, 0);
  const byRemainder = shares
    .map((share, i) => ({ i, rest: share - Math.floor(share) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    floors[i]++;
    left--;
  }
  return floors;
}

/** Four figures to a row; two, then one, as large text would split words. */
export const statColumns = (fontScale: number) =>
  fontScale >= 2.5 ? 1 : fontScale >= 1.5 ? 2 : 4;

export function chunk<T>(items: T[], size: number) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    rows.push(items.slice(i, i + size));
  return rows;
}
