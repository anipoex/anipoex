import type { SourceChapter } from "@/features/extensions/runtime";
import type { MangaKey } from "./manga-key";
import { seasonNumber } from "./to-chapters";

/** The chapters a scan found for a manga, as a notification shows them. */
export interface NewChapters {
  key: MangaKey;
  name: string;
  cover?: string;
  from: number;
  to: number;
  /** The newest of those chapters' upload time, in ms; 0 when undated. */
  uploadedAt: number;
}

/**
 * The whole chapters a source reaching `to` adds past `read`, and when the
 * newest of them came out; `offset` as the source's page numbers on.
 */
export function newRange(
  read: number,
  to: number,
  chapters: SourceChapter[] = [],
  offset = 0,
): { from: number; to: number; uploadedAt: number } | undefined {
  if (to <= read) return undefined;
  // A .5 release under the reach counts; anything at or past the next whole
  // chapter is beyond it.
  const uploadedAt = Math.max(
    0,
    ...chapters
      .filter((c) => {
        const number = seasonNumber(c.number, offset);
        return number > read && number < to + 1;
      })
      .map((c) => c.dateUpload),
  );
  return { from: read + 1, to, uploadedAt };
}

export const chapterLabel = (from: number, to: number) =>
  from === to ? `Chapter ${to}` : `Chapters ${from}–${to}`;

/**
 * The newest `cap` by upload, oldest first: posted in this order, the newest
 * shows on top. Undated ones count as the oldest.
 */
export function postOrder(list: NewChapters[], cap = 20) {
  return [...list].sort((a, b) => a.uploadedAt - b.uploadedAt).slice(-cap);
}

/** Upload times in ms run to 13 digits. */
const LATEST = 9_999_999_999_999;

/**
 * A key that sorts the newest upload first, undated last, so the order holds
 * beside notifications an earlier scan posted.
 */
export const newestFirst = (uploadedAt: number) =>
  String(LATEST - uploadedAt).padStart(13, "0");

/** "Title A, Title B, Title C and 2 more", from names in order. */
export function summaryBody(names: string[]) {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}
