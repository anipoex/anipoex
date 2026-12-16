import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect } from "react";
import { useMangaEntry } from "@/features/manga/hooks/use-manga-entry";
import { useSheetOverDetail } from "@/features/manga/hooks/use-sheet-over";
import { useSourceMatch } from "@/features/manga/hooks/use-source-match";
import { useSourceSearch } from "@/features/manga/hooks/use-source-search";
import { useTrackingEntry } from "@/features/manga/hooks/use-tracking-entry";
import { stopTitleSearch } from "@/features/manga/state/title-search";
import { anilistIdOf } from "@/features/manga/utils/manga-key";
import { sourceListHref } from "@/features/manga/utils/source-list-href";

/**
 * The route's manga and the source it reads. A pick confirms by choosing, so
 * the list carries no Save, as the tracking sheet's fields commit themselves.
 */
export function useSourceList() {
  const { expanded } = useLocalSearchParams<{ expanded?: string }>();
  const key = useSheetOverDetail((key) =>
    sourceListHref(key, expanded === "1"),
  );
  // Not found until P3 opens other sources.
  const mangaId = (key && anilistIdOf(key)) ?? Number.NaN;
  const navigation = useNavigation();
  // Read from the cache the detail filled; a cold link fetches it.
  const { manga } = useMangaEntry(String(mangaId));
  const { match } = useSourceMatch(mangaId);
  const search = useSourceSearch(manga);
  const read = useTrackingEntry(manga?.mediaListEntry?.id)?.progress ?? 0;

  // Title results live while the list is open, however it closes.
  useEffect(
    () => () => {
      if (key) stopTitleSearch(key);
    },
    [key],
  );

  return {
    manga,
    read,
    selectedId: match?.sourceId,
    expanded: expanded === "1",
    /**
     * Leaves this route only: a second call, from a double tap or a browser
     * Back during the web close, can't pop the detail too.
     */
    close: () => navigation.goBack(),
    /** Searches the picked source; the caller closes the list. */
    pick: (nextId: string) => {
      // Re-picking a found match changes nothing; no match or pending retries.
      if (nextId === match?.sourceId && match.manga) return;
      search.select(nextId);
    },
  };
}
