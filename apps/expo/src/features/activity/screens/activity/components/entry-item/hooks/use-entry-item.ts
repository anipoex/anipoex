import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useMangaTitle } from "@/features/activity/hooks/use-manga-title";
import { sendItem } from "@/features/activity/utils/to-send";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { remoteOf } from "@/features/manga/state/send-pending";
import { anilistIdOf, mangaHref } from "@/features/manga/utils/manga-key";
import { sendsOf } from "@/features/trackers/state/sends";
import { pendingSummary, remoteProgress } from "../../../utils/summary";

/** The manga's cached title and cover, and one line for what waits. */
export function useEntryItem(id: string) {
  const { key, tracker } = sendItem(id);
  const summary = useValue(() => {
    if (!key) return "";
    if (tracker)
      return sendsOf(tracker.id)[key].remove.get()
        ? `Remove from your ${tracker.name} list`
        : `Send to ${tracker.name}`;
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
