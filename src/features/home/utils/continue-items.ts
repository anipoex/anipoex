import type { ReadingPosition } from "@/features/manga/state/reading-positions";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage/chapter-storage";
import { continueChapter } from "@/features/manga/utils/next-chapter";
import {
  livePosition,
  resolvePosition,
} from "@/features/manga/utils/reading-position";
import { unreadChapters } from "@/features/manga/utils/source-classify";
import type { SourceMatch } from "@/features/manga/utils/source-match";
import { type Chapter, toChapters } from "@/features/manga/utils/to-chapters";
import { MediaListStatus } from "@/graphql/types.generated";

/**
 * `latest`: the newest chapter's upload time, in ms. No `next` when the stored
 * list (or none, a device that got the probe by sync) lacks what is unread.
 */
export interface ContinueItem {
  mangaId: number;
  unread: number;
  next?: Chapter;
  latest: number;
}

/**
 * Reading or Rereading mangas with chapters past their progress, as the
 * list's Unread counts them, or a chapter being read, newest upload first.
 */
export function continueItems({
  matches,
  stored,
  statuses,
  progress,
  lasts,
  positions = {},
  offsets = {},
  ends = {},
}: {
  matches: Record<number, SourceMatch | undefined>;
  stored: Record<number, StoredChapters | undefined>;
  statuses: Record<number, string | undefined>;
  progress: Record<number, number | undefined>;
  /** Per manga, the last chapter its source reads to in order past progress. */
  lasts: Record<number, number | undefined>;
  positions?: Record<number, ReadingPosition | undefined>;
  /** Per manga, the prequel chapters its page numbers on from. */
  offsets?: Record<number, number>;
  /** Per finished manga, its total: chapters past it are its sequel's. */
  ends?: Record<number, number | undefined>;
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
    if (!match?.manga) continue;
    const read = progress[mangaId] ?? 0;
    const last = lasts[mangaId];
    const unread = last === undefined ? 0 : unreadChapters(read, last);
    // A list stored for the page the match pointed to before is stale.
    const list =
      stored[mangaId]?.manga.url === match.manga.url
        ? stored[mangaId]
        : undefined;
    const chapters = list
      ? toChapters(
          list.chapters,
          list.manga.title,
          offsets[mangaId],
          ends[mangaId],
        )
      : [];
    const reading = resolvePosition(
      livePosition(positions[mangaId], read),
      match.sourceId,
      chapters,
    )?.chapter;
    if (!read && !reading) continue;
    if (!reading && unread === 0) continue;
    // Another season's upload doesn't bring this one forward.
    const own = new Set(
      chapters.filter((c) => !c.prequel && !c.sequel).map((c) => c.id),
    );
    const uploads = (list?.chapters ?? [])
      .filter((chapter) => own.has(chapter.url))
      .map((chapter) => chapter.dateUpload);
    items.push({
      mangaId,
      unread,
      next: reading ?? continueChapter(chapters, read),
      latest: Math.max(0, ...uploads),
    });
  }
  return items.sort((a, b) => b.latest - a.latest);
}
