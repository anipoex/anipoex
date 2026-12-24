import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useMangaTitle } from "@/features/activity/hooks/use-manga-title";
import { sendItem } from "@/features/activity/utils/to-send";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { remoteOf } from "@/features/manga/state/send-pending";
import { anilistIdOf, mangaHref } from "@/features/manga/utils/manga-key";
import { sends$ } from "@/features/trackers/mangaupdates/state/sends";
import { pendingSummary, remoteProgress } from "../../../utils/summary";

/** The manga's cached title and cover, and one line for what waits. */
export function useEntryItem(id: string) {
  const { key, mangaupdates } = sendItem(id);
  const summary = useValue(() => {
    if (!key) return "";
    if (mangaupdates)
      return sends$[key].remove.get()
        ? "Remove from your MangaUpdates list"
        : "Send to MangaUpdates";
    const pending = pendingEntries$[key].get();
    const mediaId = anilistIdOf(key);
    if (!pending || mediaId == null) return "";
    return pendingSummary(pending, remoteProgress(pending, remoteOf(mediaId)));
  });

  return {
    ...useMangaTitle(key),
    summary,
    open: () => key && router.navigate(mangaHref(key)),
  };
}
