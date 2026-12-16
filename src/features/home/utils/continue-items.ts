import type { ReadingPosition } from "@/features/manga/state/reading-positions";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage/chapter-storage";
import {
  anilistIdOf,
  type MangaKey,
  parseMangaKey,
} from "@/features/manga/utils/manga-key";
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
  matches: Record<MangaKey, SourceMatch | undefined>;
  stored: Record<MangaKey, StoredChapters | undefined>;
  statuses: Record<MangaKey, string | undefined>;
  progress: Record<MangaKey, number | undefined>;
  /** Per manga, the last chapter its source reads to in order past progress. */
  lasts: Record<MangaKey, number | undefined>;
  positions?: Record<MangaKey, ReadingPosition | undefined>;
  /** Per manga, the prequel chapters its page numbers on from. */
  offsets?: Record<MangaKey, number>;
  /** Per finished manga, its total: chapters past it are its sequel's. */
  ends?: Record<MangaKey, number | undefined>;
}): ContinueItem[] {
  const items: ContinueItem[] = [];
  for (const [raw, match] of Object.entries(matches)) {
    // Statuses are AniList's: another source's manga can't continue yet.
    const key = parseMangaKey(raw);
    const mangaId = key && anilistIdOf(key);
    if (key == null || mangaId == null) continue;
    const status = statuses[key];
    if (
      status !== MediaListStatus.Current &&
      status !== MediaListStatus.Repeating
    )
      continue;
    if (!match?.manga) continue;
    const read = progress[key] ?? 0;
    const last = lasts[key];
    const unread = last === undefined ? 0 : unreadChapters(read, last);
    // A list stored for the page the match pointed to before is stale.
    const list =
      stored[key]?.manga.url === match.manga.url ? stored[key] : undefined;
    const chapters = list
      ? toChapters(list.chapters, list.manga.title, offsets[key], ends[key])
      : [];
    const reading = resolvePosition(
      livePosition(positions[key], read),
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
