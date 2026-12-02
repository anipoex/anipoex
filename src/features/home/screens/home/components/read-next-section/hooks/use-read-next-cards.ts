import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { useReadNext } from "@/features/home/hooks/use-read-next";
import { becauseLabel } from "@/features/home/utils/read-next-card";
import { MangaSearchDocument } from "@/features/manga/graphql/manga-search.generated";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { planningAdds$ } from "@/features/manga/state/planning-adds";
import {
  bestRanking,
  compactCount,
  rankLabel,
} from "@/features/manga/utils/community-stats";
import { toSearchVariables } from "@/features/manga/utils/search-params";
import { session$ } from "@/state/session";
import { RECOMMENDED, topRated } from "../constants";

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
 * offline. With no suggestions yet it shows the year's top rated instead,
 * and See all goes to that search. Title and cover come from the cache in
 * each card.
 */
export function useReadNextCards() {
  const { items, loading } = useReadNext();
  const fallback = !loading && !items.length;
  const top = topRated();
  const topQuery = useQuery(
    MangaSearchDocument,
    fallback
      ? {
          // The search's first page for the same filters: See all opens cached.
          variables: toSearchVariables(top.params, 1),
          context: { errorMessage: "Couldn't load Read next" },
        }
      : skipToken,
  );
  const format = useValue(() => session$.user.get()?.scoreFormat);
  const signedIn = useValue(() => !!session$.user.get());
  const shown = useMemo(
    () =>
      fallback
        ? (topQuery.data?.Page?.media ?? []).flatMap((media) =>
            media ? [{ media, why: top.why }] : [],
          )
        : items.map(({ media, votes, because }) => ({
            media,
            why: becauseLabel(because, votes, format),
          })),
    [fallback, topQuery.data, top.why, items, format],
  );
  // A string, so a mark re-renders the rail only when it hides a card.
  const hidden = useValue(() =>
    shown
      .filter(
        ({ media: { id } }) =>
          planningAdds$[id].get() || pendingEntries$[id].get(),
      )
      .map(({ media }) => media.id)
      .join(),
  );

  const cards = useMemo(() => {
    const gone = new Set(hidden.split(",").map(Number));
    return shown
      .filter(({ media }) => !gone.has(media.id) && !media.mediaListEntry)
      .slice(0, RAIL_MAX)
      .map(
        ({ media, why }): ReadNextCardValues => ({
          id: media.id,
          why,
          score: media.weightedScore ?? undefined,
          members: media.popularity
            ? `${compactCount(media.popularity)} members`
            : undefined,
          rank: rankLabel(bestRanking(media.rankings)),
        }),
      );
  }, [shown, hidden]);

  return {
    cards,
    loading: loading || (fallback && topQuery.loading && !topQuery.data),
    seeAll: fallback ? top.params : RECOMMENDED,
    /** Signed out, opening a manga brings no picks: no hint then. */
    hint: fallback && signedIn,
  };
}
