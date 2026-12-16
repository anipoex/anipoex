import { useApolloClient } from "@apollo/client/react";
import { useEffect } from "react";
import { MediaStatus } from "@/graphql/types.generated";
import { PrequelsDocument } from "../graphql/manga-detail.generated";
import type {
  MangaDetailFragment,
  MangaPrequelsFragment,
} from "../graphql/manga-fragments.generated";
import { renumberProbes } from "../state/probes";
import { type Prequel, setPrequels } from "../state/season-offsets";
import { mangaKey } from "../utils/manga-key";
import {
  dayOf,
  hasSequel,
  PREQUEL_DEPTH,
  prequelOf,
  toPrequel,
} from "../utils/prequels";

/**
 * Keeps the manga's prequels from its detail, asking AniList (cache first)
 * for each one's own prequel: most manga have none and ask nothing.
 */
export function usePrequels(
  mangaId: number,
  media:
    | (Pick<MangaPrequelsFragment, "relations"> &
        Pick<MangaDetailFragment, "startDate" | "status" | "chapters">)
    | null
    | undefined,
) {
  const client = useApolloClient();
  useEffect(() => {
    if (!media) return;
    const key = mangaKey("anilist", mangaId);
    let live = true;
    (async () => {
      const prequels: Prequel[] = [];
      const start = dayOf(media.startDate);
      let node = prequelOf(media, start);
      let stoppedAt: number | undefined;
      // The depth also stops a loop in AniList's relations.
      while (node && prequels.length < PREQUEL_DEPTH) {
        const prequel = toPrequel(node);
        if (!prequel) {
          stoppedAt = node.id;
          break;
        }
        prequels.push(prequel);
        if (prequels.length === PREQUEL_DEPTH) break;
        const { data } = await client.query({
          query: PrequelsDocument,
          variables: { id: node.id },
          context: { silent: true },
        });
        node = prequelOf(data?.Media, prequel.start);
      }
      // A total while it runs is AniList's guess or a stale count.
      const chapters =
        media.status === MediaStatus.Finished ? media.chapters : undefined;
      if (live)
        setPrequels(
          key,
          {
            ...(start !== undefined && { start }),
            ...(chapters && { chapters }),
            ...(chapters && hasSequel(media) && { sequel: true as const }),
            prequels,
          },
          stoppedAt,
        );
      // Probes from before they kept their offset, counted from a list here.
      if (live) await renumberProbes(key, true);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [client, mangaId, media]);
}
