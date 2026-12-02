import type { ReadingPosition } from "@/features/manga/state/reading-positions";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage/chapter-storage";
import { continueChapter } from "@/features/manga/utils/next-chapter";
import {
  livePosition,
  resolvePosition,
} from "@/features/manga/utils/reading-position";
import type { SourceMatch } from "@/features/manga/utils/source-match";
import {
  type Chapter,
  toChapters,
  unreadCount,
} from "@/features/manga/utils/to-chapters";
import { MediaListStatus } from "@/graphql/types.generated";

/** `latest`: the newest chapter's upload time, in ms. */
export interface ContinueItem {
  mangaId: number;
  unread: number;
  next: Chapter;
  latest: number;
}

/**
 * Reading or Rereading mangas whose matched source page has chapters past
 * their progress, or a chapter being read, newest upload first.
 */
export function continueItems({
  matches,
  stored,
  statuses,
  progress,
  positions = {},
  offsets = {},
}: {
  matches: Record<number, SourceMatch | undefined>;
  stored: Record<number, StoredChapters | undefined>;
  statuses: Record<number, string | undefined>;
  progress: Record<number, number | undefined>;
  positions?: Record<number, ReadingPosition | undefined>;
  /** Per manga, the prequel chapters its page numbers on from. */
  offsets?: Record<number, number>;
}): ContinueItem[] {
  const items: ContinueItem[] = [];
  for (const [key, match] of Object.entries(matches)) {
    const mangaId = Number(key);
    const status = statuses[mangaId];
    if (
      status !== MediaListStatus.Current &&
      status !== MediaListStatus.Repeating
    )
      continue;
    const list = stored[mangaId];
    const read = progress[mangaId];
    // A list stored for the page the match pointed to before is stale.
    if (!match?.manga || !list || list.manga.url !== match.manga.url) continue;
    const chapters = toChapters(
      list.chapters,
      list.manga.title,
      offsets[mangaId],
    );
    const reading = resolvePosition(
      livePosition(positions[mangaId], read ?? 0),
      match.sourceId,
      chapters,
    )?.chapter;
    if (!read && !reading) continue;
    const next = reading ?? continueChapter(chapters, read ?? 0);
    if (!next) continue;
    items.push({
      mangaId,
      unread: unreadCount(chapters, read ?? 0),
      next,
      latest: Math.max(...list.chapters.map((chapter) => chapter.dateUpload)),
    });
  }
  return items.sort((a, b) => b.latest - a.latest);
}
