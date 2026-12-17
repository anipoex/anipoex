import { useApolloClient } from "@apollo/client/react";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { MangaSearchDocument } from "@/features/manga/graphql/manga-search.generated";
import { localCatalog } from "@/features/manga/utils/catalog";
import {
  keyParts,
  mangaHref,
  mangaKey,
} from "@/features/manga/utils/manga-key";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { MediaSort } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { anilistTwin } from "../utils/anilist-twin";

type Twin = { id: number; title: string };

/**
 * Before a MangaUpdates series is first added: one AniList title search, as
 * AniList stays the base. Only a read; nothing is saved to AniList.
 */
export function useAddCheck(manga: MangaDetail, open: () => void) {
  const client = useApolloClient();
  const [twin, setTwin] = useState<Twin | null>(null);
  // A ref, so a double tap's second press sees the first one running.
  const checking = useRef(false);
  const fromSeries =
    !!manga.key &&
    keyParts(manga.key).source === "mangaupdates" &&
    !manga.mediaListEntry;

  const add = async () => {
    const search = manga.title?.userPreferred;
    if (!fromSeries || !search || !manga.key) return open();
    if (checking.current) return;
    localCatalog.linkOnSave(manga.key, undefined);
    // Offline the save lands on the device; the check would only hang.
    if (!network$.online.peek()) return open();
    checking.current = true;
    try {
      const { data } = await client.query({
        query: MangaSearchDocument,
        variables: { page: 1, search, sort: [MediaSort.SearchMatch] },
        context: { silent: true },
      });
      const { english, romaji, native } = manga.title ?? {};
      const hit = anilistTwin(data?.Page?.media, [
        search,
        english,
        romaji,
        native,
        ...(manga.synonyms ?? []),
      ]);
      if (!hit) return open();
      const title = hit.title?.userPreferred ?? search;
      if (hit.mediaListEntry) {
        toast(`“${title}” is already on your AniList list`);
        router.push(mangaHref(mangaKey("anilist", hit.id)));
        return;
      }
      setTwin({ id: hit.id, title });
    } catch {
      // AniList out of reach: the save lands on the device all the same.
      open();
    } finally {
      checking.current = false;
    }
  };

  const dialog = (
    <Dialog
      title="Also on AniList"
      description={`AniList has “${twin?.title ?? ""}”. Track it there, or keep this MangaUpdates entry.`}
      open={!!twin}
      onOpenChange={(isOpen) => !isOpen && setTwin(null)}
      actions={[
        {
          label: "Use AniList",
          onPress: () =>
            twin && router.push(mangaHref(mangaKey("anilist", twin.id))),
        },
        {
          label: "Keep MangaUpdates",
          onPress: () => {
            if (twin && manga.key)
              localCatalog.linkOnSave(manga.key, { anilist: String(twin.id) });
            open();
          },
        },
        {
          label: "It's another manga",
          onPress: () => {
            // Also drops a match confirmed before it was removed.
            if (manga.key)
              localCatalog.linkOnSave(manga.key, { anilist: null });
            open();
          },
        },
      ]}
      alert
    />
  );

  return { add, dialog };
}
