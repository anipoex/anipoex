import { describe, expect, it } from "bun:test";
import type { SourceChapter } from "@/features/extensions";
import type { ReadingPosition } from "@/features/manga/state/reading-positions";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage/chapter-storage";
import { MediaListStatus } from "@/graphql/types.generated";
import { continueItems } from "./continue-items";

const chapter = (number: number, dateUpload: number): SourceChapter => ({
  url: `/c${number}`,
  name: `Chapter ${number}`,
  number,
  scanlator: null,
  dateUpload,
  memo: null,
});

// Sources list newest first.
const stored = (url: string, numbers: number[], day = 0): StoredChapters => ({
  manga: { url, title: "Example" },
  chapters: numbers
    .toReversed()
    .map((number) => chapter(number, (day + number) * 86_400_000)),
});

const match = (url: string) => ({
  sourceId: "source-1",
  manga: { url, title: "Example" },
});

const reading = { 1: MediaListStatus.Current, 2: MediaListStatus.Current };

describe("continueItems", () => {
  const at = (number: number): ReadingPosition => ({
    sourceId: "source-1",
    chapterId: `/c${number}`,
    number,
    scanlator: null,
    page: 5,
    pages: 20,
    offset: 0,
    readAt: 1,
  });

  it("continues from a saved position", () => {
    const items = continueItems({
      matches: { 1: match("/m1") },
      stored: { 1: stored("/m1", [9, 10, 11, 12, 13]) },
      statuses: reading,
      progress: { 1: 9 },
      positions: { 1: at(12) },
    });
    expect(items[0].next.number).toBe(12);
  });

  it("lists a manga started only by a position", () => {
    const items = continueItems({
      matches: { 1: match("/m1") },
      stored: { 1: stored("/m1", [1, 2]) },
      statuses: reading,
      progress: { 1: 0 },
      positions: { 1: at(1) },
    });
    expect(items.map((item) => item.next.number)).toEqual([1]);
  });

  it("drops a position saved past a finished manga's end", () => {
    const items = (progress: number) =>
      continueItems({
        matches: { 1: match("/m1") },
        stored: { 1: stored("/m1", [80, 81, 82]) },
        statuses: reading,
        progress: { 1: progress },
        positions: { 1: at(82) },
        ends: { 1: 81 },
      });
    expect(items(81)).toEqual([]);
    expect(items(80)[0].next.number).toBe(81);
  });

  it("orders by this season's uploads, not the sequel's", () => {
    const items = continueItems({
      matches: { 1: match("/m1"), 2: match("/m2") },
      // Day 82's upload is the sequel's; the other manga's last is day 81.5.
      stored: {
        1: stored("/m1", [80, 81, 82]),
        2: stored("/m2", [5, 6], 75.5),
      },
      statuses: reading,
      progress: { 1: 80, 2: 5 },
      ends: { 1: 81 },
    });
    expect(items.map((item) => item.mangaId)).toEqual([2, 1]);
  });

  it("ignores a position its progress already read", () => {
    const items = continueItems({
      matches: { 1: match("/m1") },
      stored: { 1: stored("/m1", [11, 12, 13]) },
      statuses: reading,
      progress: { 1: 12 },
      positions: { 1: at(12) },
    });
    expect(items[0].next.number).toBe(13);
  });

  it("includes a manga with chapters past its progress", () => {
    const items = continueItems({
      matches: { 1: match("/m1") },
      stored: { 1: stored("/m1", [9, 10, 11, 12]) },
      statuses: reading,
      progress: { 1: 10 },
    });
    expect(items).toHaveLength(1);
    expect(items[0].mangaId).toBe(1);
    expect(items[0].unread).toBe(2);
    expect(items[0].next.number).toBe(11);
    expect(items[0].latest).toBe(12 * 86_400_000);
  });

  it("keeps only Reading and Rereading entries", () => {
    const ids = [1, 2, 3, 4, 5, 6, 7];
    const items = continueItems({
      matches: Object.fromEntries(ids.map((id) => [id, match("/m")])),
      stored: Object.fromEntries(ids.map((id) => [id, stored("/m", [1, 2])])),
      statuses: {
        1: MediaListStatus.Current,
        2: MediaListStatus.Repeating,
        3: MediaListStatus.Paused,
        4: MediaListStatus.Completed,
        5: MediaListStatus.Dropped,
        6: MediaListStatus.Planning,
        7: undefined,
      },
      progress: Object.fromEntries(ids.map((id) => [id, 1])),
      positions: { 6: at(1), 7: at(1) },
    });
    expect(items.map((item) => item.mangaId).sort()).toEqual([1, 2]);
  });

  it("excludes a manga without a found match", () => {
    const list = stored("/m1", [9, 10, 11]);
    expect(
      continueItems({
        matches: {
          1: undefined,
          2: { sourceId: "source-1", manga: null },
          3: { sourceId: "source-1" },
        },
        stored: { 1: list, 2: list, 3: list },
        statuses: { ...reading, 3: MediaListStatus.Current },
        progress: { 1: 5, 2: 5, 3: 5 },
      }),
    ).toEqual([]);
  });

  it("excludes a stored list of another page", () => {
    expect(
      continueItems({
        matches: { 1: match("/new") },
        stored: { 1: stored("/old", [9, 10, 11]) },
        statuses: reading,
        progress: { 1: 5 },
      }),
    ).toEqual([]);
  });

  it("excludes mangas off the list, unstarted or caught up", () => {
    expect(
      continueItems({
        matches: { 1: match("/m"), 2: match("/m"), 3: match("/m") },
        stored: {
          1: stored("/m", [1, 2]),
          2: stored("/m", [1, 2]),
          3: stored("/m", [1, 2]),
        },
        statuses: { ...reading, 3: MediaListStatus.Current },
        progress: { 1: undefined, 2: 0, 3: 2 },
      }),
    ).toEqual([]);
  });

  it("sorts by the newest chapter, newest first", () => {
    const items = continueItems({
      matches: { 1: match("/a"), 2: match("/b") },
      stored: { 1: stored("/a", [1, 2]), 2: stored("/b", [1, 2], 100) },
      statuses: reading,
      progress: { 1: 1, 2: 1 },
    });
    expect(items.map((item) => item.mangaId)).toEqual([2, 1]);
  });
});
