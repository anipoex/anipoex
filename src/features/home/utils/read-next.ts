import type { MangaRecommendationsFragment } from "@/features/manga/graphql/manga-fragments.generated";
import { scoreScale } from "@/features/manga/utils/score-scale";
import {
  MediaFormat,
  MediaListStatus,
  type ScoreFormat,
} from "@/graphql/types.generated";

export const MAX_PICKS = 10;
// How far down the read list a pick may come from, so the cache watch stays
// small: the ones read last or rated highest are the ones opened here.
const MAX_CANDIDATES = 50;
// An unscored manga the user reads counts like an 8/10.
const UNSCORED_WEIGHT = 0.8;
const READ = new Set<MediaListStatus | null>([
  MediaListStatus.Current,
  MediaListStatus.Repeating,
  MediaListStatus.Completed,
]);

type Recommendation = NonNullable<
  NonNullable<MangaRecommendationsFragment["recommendations"]>["nodes"]
>[number];

export type ReadNextMedia = NonNullable<
  NonNullable<Recommendation>["mediaRecommendation"]
>;

/** A pick's cached recommendations: partial while the detail isn't fetched. */
export type CachedRecommendations =
  | { recommendations?: { nodes?: (Recommendation | null)[] | null } | null }
  | null
  | undefined;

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
 * The manga the user read (Reading, Rereading, Completed) that could be
 * picks, high scores first, then the ones read last; a low score leaves one
 * out. Only those whose detail is cached become picks (`rankSuggestions`).
 */
export function pickCandidates(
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
    .slice(0, MAX_CANDIDATES)
    .map(({ updatedAt: _, ...pick }) => pick);
}

const suggestable = (
  rec: Recommendation | null | undefined,
): rec is Recommendation & { mediaRecommendation: ReadNextMedia } => {
  const media = rec?.mediaRecommendation;
  return (
    !!media &&
    (rec.rating ?? 0) > 0 &&
    !media.mediaListEntry &&
    !media.isAdult &&
    media.format !== MediaFormat.Novel
  );
};

/**
 * Takes the first `MAX_PICKS` candidates whose recommendations are cached
 * (`cached[i]` is candidate i's), sums the weighted votes of a manga
 * suggested by several and orders them all. A listed, adult or novel
 * suggestion, or one readers voted down, is left out.
 */
export function rankSuggestions(
  candidates: Pick[],
  cached: CachedRecommendations[],
): ReadNextItem[] {
  const ranked = new Map<
    number,
    ReadNextItem & { rank: number; best: number }
  >();
  let picks = 0;
  candidates.forEach((pick, i) => {
    const nodes = cached[i]?.recommendations?.nodes;
    if (!nodes || picks >= MAX_PICKS) return;
    picks++;
    for (const rec of nodes) {
      if (!suggestable(rec)) continue;
      const media = rec.mediaRecommendation;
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

/** What the weights and the "because" text read, so equal picks key alike. */
export const picksKey = (picks: Pick[]) =>
  picks
    .map((pick) => `${pick.id}:${pick.weight}:${pick.score}:${pick.title}`)
    .join();
