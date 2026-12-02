import { scoreScale } from "@/features/manga/utils/score-scale";
import {
  MediaListStatus,
  MediaRankType,
  type ScoreFormat,
} from "@/graphql/types.generated";
import type {
  ReadNextQuery,
  ReadNextQueryVariables,
  ReadNextRecommendationFragment,
} from "../graphql/read-next.generated";

export const MAX_PICKS = 10;
// An unscored manga the user reads counts like an 8/10.
const UNSCORED_WEIGHT = 0.8;
const READ = new Set<MediaListStatus | null>([
  MediaListStatus.Current,
  MediaListStatus.Repeating,
  MediaListStatus.Completed,
]);

export type ReadNextMedia = NonNullable<
  ReadNextRecommendationFragment["mediaRecommendation"]
>;

/** The fields of a cached MangaList entry a pick needs. */
export interface PickEntry {
  status: MediaListStatus | null;
  progress: number | null;
  updatedAt: number | null;
  score: number | null;
  media: { id: number; title: { userPreferred: string | null } | null } | null;
}

export interface Pick {
  id: number;
  title: string;
  /** The user's score when it's high, else 0. */
  score: number;
  weight: number;
}

export interface ReadNextItem {
  media: ReadNextMedia;
  /** Net votes from the pick that gives it the most ("214 agree"). */
  votes: number;
  because: Pick;
}

/**
 * The manga the user read last (Reading, Rereading, Completed), high scores
 * first; a low score leaves one out. Returned in id order, so the same picks
 * make the same query.
 */
export function readNextPicks(
  entries: (PickEntry | null)[],
  format: ScoreFormat | null | undefined,
): Pick[] {
  // Without the format a score can't be read, so only recency counts.
  const max = format ? scoreScale(format).max : undefined;
  const seen = new Set<number>();
  const picks = [];
  for (const entry of entries) {
    const id = entry?.media?.id;
    if (!entry || id == null || seen.has(id)) continue;
    seen.add(id);
    if (!READ.has(entry.status) || !entry.progress) continue;
    const score = max ? (entry.score ?? 0) : 0;
    const high = max != null && score * 10 >= max * 8;
    if (score && !high) continue;
    picks.push({
      id,
      title: entry.media?.title?.userPreferred ?? "",
      score,
      weight: max && high ? score / max : UNSCORED_WEIGHT,
      updatedAt: entry.updatedAt ?? 0,
    });
  }
  return picks
    .sort((a, b) => b.score - a.score || b.updatedAt - a.updatedAt)
    .slice(0, MAX_PICKS)
    .sort((a, b) => a.id - b.id)
    .map(({ updatedAt: _, ...pick }) => pick);
}

/** One block per id; the rest stay off, never sent without a mediaId. */
export function readNextVariables(ids: number[]): ReadNextQueryVariables {
  const variables: Record<string, number | boolean | null> = {};
  for (let i = 0; i < MAX_PICKS; i++) {
    variables[`m${i}`] = ids[i] ?? null;
    variables[`has${i}`] = i < ids.length;
  }
  return variables as ReadNextQueryVariables;
}

/**
 * AniList filters and sorts within each pick's block; this sums the weighted
 * votes of a manga suggested by several picks and orders them all. `listed`
 * keeps the ones filed since the fetch.
 */
export function rankSuggestions(
  picks: Pick[],
  data: ReadNextQuery | undefined,
  listed = false,
): ReadNextItem[] {
  const ranked = new Map<
    number,
    ReadNextItem & { rank: number; best: number }
  >();
  picks.forEach((pick, i) => {
    const block = data?.[`p${i}` as keyof ReadNextQuery];
    for (const rec of block?.recommendations ?? []) {
      const media = rec?.mediaRecommendation;
      // Filed since the fetch, or let through by onList (Planning).
      if (!media || (media.mediaListEntry && !listed) || media.isAdult)
        continue;
      const votes = rec.rating ?? 0;
      const weight = votes * pick.weight;
      const item = ranked.get(media.id);
      if (!item) {
        ranked.set(media.id, {
          media,
          votes,
          because: pick,
          rank: weight,
          best: weight,
        });
        continue;
      }
      item.rank += weight;
      if (weight > item.best)
        Object.assign(item, { votes, because: pick, best: weight });
    }
  });
  return [...ranked.values()]
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        (b.media.weightedScore ?? 0) - (a.media.weightedScore ?? 0) ||
        a.media.id - b.media.id,
    )
    .map(({ media, votes, because }) => ({ media, votes, because }));
}

/** The best all-time rank, rated before popular on a tie ("#12 top rated"). */
export function bestRanking(rankings: ReadNextMedia["rankings"]) {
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

/** What the weights and the "because" text read, so equal picks key alike. */
export const picksKey = (picks: Pick[]) =>
  picks
    .map((pick) => `${pick.id}:${pick.weight}:${pick.score}:${pick.title}`)
    .join();
