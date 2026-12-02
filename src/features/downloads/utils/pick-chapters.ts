import {
  type Chapter,
  isRead,
  parseChapterNumbers,
  seasonNumber,
  toDouble,
} from "@/features/manga/utils/to-chapters";
import { chapterHash } from "./paths";

// The menu rebuilds on each finished or deleted download and hashed every
// chapter six times a build (~100 ms of a dev build's toolbar for 201 chapters).
const hashes = new WeakMap<Chapter, string>();
const hashOf = (chapter: Chapter) => {
  let hash = hashes.get(chapter);
  if (hash === undefined) {
    hash = chapterHash(chapter.id);
    hashes.set(chapter, hash);
  }
  return hash;
};

export type DownloadPick = "next" | "next5" | "next10" | "unread" | "all";

const COUNT: Record<DownloadPick, number> = {
  next: 1,
  next5: 5,
  next10: 10,
  unread: Infinity,
  all: Infinity,
};

/**
 * Newest-first chapters → oldest-first picks: one row per number, none
 * already downloaded.
 */
export function pickChapters(
  chapters: Chapter[],
  pick: DownloadPick,
  progress: number,
  downloadedHashes: Set<string>,
  preferScanlator: string | null,
): Chapter[] {
  // An unnumbered chapter is its own group, keyed by id.
  const groups = new Map<string | number, Chapter[]>();
  for (const c of chapters) {
    // Every copy of each would be its own group: one is opened by hand.
    if (c.prequel) continue;
    const key = c.number < 0 ? c.id : c.number;
    const group = groups.get(key);
    if (group) group.push(c);
    else groups.set(key, [c]);
  }

  const picked: Chapter[] = [];
  for (const group of groups.values()) {
    if (group.some((c) => downloadedHashes.has(hashOf(c)))) continue;
    if (pick !== "all" && !(group[0].number >= 0 && group[0].number > progress))
      continue;
    picked.push(
      group.find((c) => preferScanlator && c.scanlator === preferScanlator) ??
        group[0],
    );
  }

  const known = picked
    .filter((c) => c.number >= 0)
    .sort((a, b) => a.number - b.number);
  const unknown = picked.filter((c) => c.number < 0).reverse();
  return [...known, ...unknown].slice(0, COUNT[pick]);
}

/**
 * The scanlator of the highest-numbered chapter read (≤ progress) or
 * downloaded; null if none.
 */
export function preferredScanlator(
  chapters: Chapter[],
  progress: number,
  downloadedHashes: Set<string>,
): string | null {
  let best: Chapter | null = null;
  for (const c of chapters) {
    if (c.number < 0) continue;
    const used = isRead(progress, c.number) || downloadedHashes.has(hashOf(c));
    if (used && (!best || c.number > best.number)) best = c;
  }
  return best?.scanlator ?? null;
}

/**
 * Whether any pick past `progress` has a chapter left (`unread`) and whether
 * All has (`missing`), from a source's stored list as it came: only unread
 * chapters are hashed, so a grid card can afford it. Numbers are read as the
 * detail reads them: a source that gives none (-1) leaves them in the names.
 */
type StoredChapter = { url: string; number: number; name: string };

// A card re-reads these on every render: a stored list is replaced, never
// edited, so its group count and each chapter's hash are worked out once.
// Per list, the offset it was counted with and its count.
const groupCounts = new WeakMap<StoredChapter[], [number, number]>();
const numberings = new WeakMap<StoredChapter[], number[]>();

const numbersOf = (chapters: StoredChapter[], mangaTitle: string) => {
  let numbers = numberings.get(chapters);
  if (numbers === undefined) {
    // Parsing costs ~5 ms for 269 names on a phone: only lists that need it.
    numbers = chapters.every((c) => c.number >= 0)
      ? chapters.map((c) => c.number)
      : parseChapterNumbers(mangaTitle, chapters).map((n) =>
          toDouble(n.chapter ?? "-1"),
        );
    numberings.set(chapters, numbers);
  }
  return numbers;
};
const storedHashes = new WeakMap<StoredChapter, string>();

const storedHashOf = (chapter: StoredChapter) => {
  let hash = storedHashes.get(chapter);
  if (hash === undefined) {
    hash = chapterHash(chapter.url);
    storedHashes.set(chapter, hash);
  }
  return hash;
};

export function pickFlags(
  chapters: StoredChapter[],
  mangaTitle: string,
  progress: number,
  downloadedHashes: Set<string>,
  offset = 0,
) {
  const parsed = numbersOf(chapters, mangaTitle);
  const numbers = offset
    ? parsed.map((number) => seasonNumber(number, offset))
    : parsed;
  const covered = new Map<number, boolean>();
  chapters.forEach((c, i) => {
    const number = numbers[i];
    if (!(number > progress) || covered.get(number)) return;
    covered.set(number, downloadedHashes.has(storedHashOf(c)));
  });
  const cached = groupCounts.get(chapters);
  let groups = cached?.[0] === offset ? cached[1] : undefined;
  if (groups === undefined) {
    // Prequel chapters are no download of this manga's, as in the picks.
    groups = new Set(
      chapters.flatMap<string | number>((c, i) =>
        numbers[i] >= 0 ? [numbers[i]] : parsed[i] < 0 ? [c.url] : [],
      ),
    ).size;
    groupCounts.set(chapters, [offset, groups]);
  }
  // Downloads of the prequel's chapters cover none of this manga's.
  // A set: a source can list one link twice, and it downloads once.
  const prequelDownloads = offset
    ? new Set(
        chapters
          .filter((_, i) => numbers[i] < 0 && parsed[i] >= 0)
          .map(storedHashOf)
          .filter((hash) => downloadedHashes.has(hash)),
      ).size
    : 0;
  return {
    unread: [...covered.values()].some((done) => !done),
    missing: groups > downloadedHashes.size - prequelDownloads,
  };
}
