import { useValue } from "@legendapp/state/react";
import { latestChapterOf } from "@/features/manga/utils/latest-chapter";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { unreadChapters } from "@/features/manga/utils/source-classify";

/**
 * The +N the source sheet shows; with nothing chosen, the best readable
 * source's. Undefined with no match or nothing read.
 */
export function useUnreadCount(
  key: MangaKey,
  progress: number,
): number | undefined {
  const latest = useValue(() => latestChapterOf(key, progress));
  return latest === undefined ? undefined : unreadChapters(progress, latest);
}
