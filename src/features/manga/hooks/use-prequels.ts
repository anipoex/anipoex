import { useApolloClient } from "@apollo/client/react";
import { useEffect } from "react";
import { PrequelsDocument } from "../graphql/manga-detail.generated";
import type { MangaPrequelsFragment } from "../graphql/manga-fragments.generated";
import { type Prequel, setPrequels } from "../state/season-offsets";
import { PREQUEL_DEPTH, prequelOf, toPrequel } from "../utils/prequels";

/**
 * Keeps the manga's prequels from its detail, asking AniList (cache first)
 * for each one's own prequel: most manga have none and ask nothing.
 */
export function usePrequels(
  mangaId: number,
  media: Pick<MangaPrequelsFragment, "relations"> | null | undefined,
) {
  const client = useApolloClient();
  useEffect(() => {
    if (!media) return;
    let live = true;
    (async () => {
      const prequels: Prequel[] = [];
      let node = prequelOf(media);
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
        node = prequelOf(data?.Media);
      }
      if (live) setPrequels(mangaId, prequels, stoppedAt);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [client, mangaId, media]);
}
