import type { ReadingPosition } from "../state/reading-positions";
import { anilistIdOf, parseMangaKey } from "./manga-key";
import { type Chapter, isRead } from "./to-chapters";

/**
 * Page 1 at no offset is the chapter's top: it keeps the chapter but no page.
 * An old record's offset can be null (a NaN that went through JSON).
 */
export const pastTop = ({ page, offset }: { page: number; offset: number }) =>
  page > 1 || offset > 0;

type Place = Pick<ReadingPosition, "page" | "offset" | "number">;

/**
 * Whether a page read stays over a chapter's top: a top only moves it on to a
 * later chapter, and an unnumbered one (negative) never does.
 */
export const outranksTop = (place: Place, top: Place) =>
  pastTop(place) &&
  !pastTop(top) &&
  (top.number < 0 || top.number <= place.number);

/** How far down its last page a manga not on the list counts as read. */
const END_OFFSET = 0.9;

/**
 * Off the list (`progress` null) only the end of its last page reads it: a
 * one-page strip is on its last page from the first scroll.
 */
export function livePosition(
  position: ReadingPosition | undefined,
  progress: number | null,
) {
  if (!position) return undefined;
  const read =
    progress === null
      ? position.page >= position.pages && position.offset >= END_OFFSET
      : isRead(progress, position.number);
  return read ? undefined : position;
}

export interface ResolvedPosition {
  chapter: Chapter;
  page: number;
  offset: number;
}

const exact = (
  position: ReadingPosition,
  sourceId: string | undefined,
  chapterId: string,
) => position.sourceId === sourceId && position.chapterId === chapterId;

/**
 * The saved chapter in the current source's list. Another source or url cuts
 * its pages differently, so only the same chapter keeps the page.
 */
export function resolvePosition(
  position: ReadingPosition | undefined,
  sourceId: string | undefined,
  chapters: Chapter[],
): ResolvedPosition | undefined {
  if (!position) return undefined;
  const same = chapters.find((c) => exact(position, sourceId, c.id));
  // Saved before the end was known: the sequel's row is no place in this one.
  if (same?.sequel) return undefined;
  if (same)
    return { chapter: same, page: position.page, offset: position.offset };
  if (position.number < 0) return undefined;
  const numbered = chapters.filter((c) => c.number === position.number);
  const chapter =
    numbered.find((c) => c.scanlator === position.scanlator) ?? numbered[0];
  return chapter && { chapter, page: 1, offset: 0 };
}

/** "Page 8 of 40" on the row of the exact saved chapter. */
export const pageLabel = (
  position: ReadingPosition | undefined,
  sourceId: string | undefined,
  chapterId: string,
) =>
  position && exact(position, sourceId, chapterId) && pastTop(position)
    ? `Page ${position.page} of ${position.pages}`
    : undefined;

/**
 * For a sync: whether a stored position is read by `progress` (as in
 * `livePosition`; undefined when the manga's entry isn't known here).
 */
export const deadPosition = (
  value: unknown,
  progress: number | null | undefined,
) =>
  progress !== undefined &&
  !!value &&
  !livePosition(value as ReadingPosition, progress);

/**
 * `deadPosition` for the position stored under `raw`: only AniList gives a
 * progress, so any other manga's position, or a key that won't parse, stays.
 */
export function deadStoredPosition(
  raw: string,
  value: unknown,
  progressOf: (anilistId: number) => number | null | undefined,
) {
  const key = parseMangaKey(raw);
  const id = key && anilistIdOf(key);
  return deadPosition(value, id ? progressOf(id) : undefined);
}
