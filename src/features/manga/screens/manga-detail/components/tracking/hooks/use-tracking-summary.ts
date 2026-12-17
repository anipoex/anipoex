import { useValue } from "@legendapp/state/react";
import { toast } from "@/components/ui/toast";
import { MANGA_STATUSES } from "@/features/manga/constants";
import {
  type MangaTracking,
  useTrackingEntry,
} from "@/features/manga/hooks/use-tracking-entry";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import { chapterOffset } from "@/features/manga/state/season-offsets";
import { source$ } from "@/features/manga/state/source";
import { readMatch } from "@/features/manga/utils/source-match";
import {
  lastChapterNumber,
  toChapters,
} from "@/features/manga/utils/to-chapters";
import type { MangaDetail } from "@/features/manga/utils/to-detail";

/** The entry as the summary button reads it: status, progress and percent. */
export function useTrackingSummary(manga: MangaDetail) {
  const cached = useTrackingEntry(
    manga.local ? null : manga.mediaListEntry?.id,
  );
  // The gist's entry: no AniList list entry has its id.
  const tracking = manga.local
    ? ((manga.mediaListEntry ?? {}) as MangaTracking)
    : cached;

  const status = tracking?.status;
  const label = status && MANGA_STATUSES[status];

  // AniList has no total while a manga runs: the selected source's last one.
  const sourceLast = useValue(() => {
    const key = manga.key;
    const match = readMatch(source$[key].get());
    if (!match?.manga) return 0;
    const list = chapters$[chaptersKey(key, match.sourceId)].get();
    if (list?.manga.url !== match.manga.url) return 0;
    const offset = chapterOffset(
      key,
      match.sourceId,
      list.manga.title,
      list.chapters,
    );
    return lastChapterNumber(
      toChapters(list.chapters, list.manga.title, offset),
    );
  });
  const total = manga.chapters || sourceLast;
  const progress = tracking?.progress ?? 0;
  const ratio = total ? Math.min(progress / total, 1) : 0;
  const percent = Math.round(ratio * 100);

  /** Opens the editor; a local manga's entry can't be saved yet. */
  const edit = (open: () => void) =>
    // shortcut: read-only until P4 saves local manga to the gist.
    manga.local ? toast("Tracking local manga comes next") : open();

  return { tracking, label, total, progress, percent, edit };
}
