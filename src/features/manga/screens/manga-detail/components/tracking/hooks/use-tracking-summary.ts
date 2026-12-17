import { useValue } from "@legendapp/state/react";
import { MANGA_STATUSES } from "@/features/manga/constants";
import {
  type MangaTracking,
  useTrackingEntry,
} from "@/features/manga/hooks/use-tracking-entry";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import { chapterOffset } from "@/features/manga/state/season-offsets";
import { source$ } from "@/features/manga/state/source";
import { localCatalog } from "@/features/manga/utils/catalog";
import { fromHundred } from "@/features/manga/utils/score-scale";
import { readMatch } from "@/features/manga/utils/source-match";
import {
  lastChapterNumber,
  toChapters,
} from "@/features/manga/utils/to-chapters";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { session$ } from "@/state/session";

/** The entry as the summary button reads it: status, progress and percent. */
export function useTrackingSummary(manga: MangaDetail) {
  const cached = useTrackingEntry(
    manga.local ? null : manga.mediaListEntry?.id,
  );
  // The gist's entry, there with no status too: no AniList entry has its id.
  const local = useValue(() =>
    manga.local ? localCatalog.entry(manga.key)?.tracking : undefined,
  );
  const format = useValue(() => session$.user.get()?.scoreFormat);
  const tracking: MangaTracking = local
    ? { ...local, score: fromHundred(local.score ?? 0, format) }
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

  return { tracking, label, total, progress, percent };
}
