import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect } from "react";
import { useEntryProgress } from "@/features/manga/hooks/use-entry-progress";
import { useMangaEntry } from "@/features/manga/hooks/use-manga-entry";
import { useSheetOverDetail } from "@/features/manga/hooks/use-sheet-over";
import { useSourceMatch } from "@/features/manga/hooks/use-source-match";
import { useSourceSearch } from "@/features/manga/hooks/use-source-search";
import { source$ } from "@/features/manga/state/source";
import { stopTitleSearch } from "@/features/manga/state/title-search";
import { sourceListHref } from "@/features/manga/utils/source-list-href";
import { readMatch } from "@/features/manga/utils/source-match";

/**
 * The route's manga and the source it reads. A pick confirms by choosing, so
 * the list carries no Save, as the tracking sheet's fields commit themselves.
 */
export function useSourceList() {
  const { expanded } = useLocalSearchParams<{ expanded?: string }>();
  const key = useSheetOverDetail((key) =>
    sourceListHref(key, expanded === "1"),
  );
  const navigation = useNavigation();
  // Read from the cache the detail filled; a cold link fetches it.
  const { manga } = useMangaEntry(key);
  const { match } = useSourceMatch(key);
  const search = useSourceSearch(manga);
  const read = useEntryProgress(manga);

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
      // Read here: from `match`, each pick redraws every row as the list closes.
      const current = readMatch(key && source$[key].peek());
      // Re-picking a found match changes nothing; no match or pending retries.
      if (nextId === current?.sourceId && current.manga) return;
      search.select(nextId);
    },
  };
}
