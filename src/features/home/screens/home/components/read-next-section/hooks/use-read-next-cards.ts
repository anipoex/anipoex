import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { useReadNext } from "@/features/home/hooks/use-read-next";
import { bestRanking } from "@/features/home/utils/read-next";
import {
  becauseLabel,
  compactCount,
  rankLabel,
} from "@/features/home/utils/read-next-card";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { planningAdds$ } from "@/features/manga/state/planning-adds";
import { session$ } from "@/state/session";

// Enough to scroll through; See all shows the rest.
const RAIL_MAX = 20;

/** A card's values: primitives, so a memo card redraws only when they change. */
export interface ReadNextCardValues {
  id: number;
  why: string;
  /** AniList's weighted score, 0–100. */
  score?: number;
  members?: string;
  rank?: string;
}

/**
 * The rail's cards, without the ones being added to Planning or queued
 * offline. Title and cover come from the cache in each card.
 */
export function useReadNextCards() {
  const { items, loading } = useReadNext();
  const format = useValue(() => session$.user.get()?.scoreFormat);
  // A string, so a mark re-renders the rail only when it hides a card.
  const hidden = useValue(() =>
    items
      .filter(
        ({ media: { id } }) =>
          planningAdds$[id].get() || pendingEntries$[id].get(),
      )
      .map(({ media }) => media.id)
      .join(),
  );

  const cards = useMemo(() => {
    const gone = new Set(hidden.split(",").map(Number));
    return items
      .filter(({ media }) => !gone.has(media.id))
      .slice(0, RAIL_MAX)
      .map(
        ({ media, votes, because }): ReadNextCardValues => ({
          id: media.id,
          why: becauseLabel(because, votes, format),
          score: media.weightedScore ?? undefined,
          members: media.popularity
            ? `${compactCount(media.popularity)} members`
            : undefined,
          rank: rankLabel(bestRanking(media.rankings)),
        }),
      );
  }, [items, hidden, format]);

  return { cards, loading: loading && !items.length };
}
