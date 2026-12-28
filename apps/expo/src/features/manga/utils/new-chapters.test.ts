import { describe, expect, it } from "bun:test";
import type { SourceChapter } from "@/features/extensions/runtime";
import { mangaKey } from "./manga-key";
import {
  chapterLabel,
  type NewChapters,
  newestFirst,
  newRange,
  postOrder,
  summaryBody,
} from "./new-chapters";

const chapter = (number: number, dateUpload: number): SourceChapter => ({
  url: `/c/${number}`,
  name: `Chapter ${number}`,
  number,
  scanlator: null,
  dateUpload,
  memo: null,
});

const manga = (id: number, uploadedAt: number): NewChapters => ({
  key: `${id}`,
  name: `Title ${id}`,
  from: 1,
  to: 1,
  uploadedAt,
});

describe("newRange", () => {
  it("one new chapter", () => {
    expect(newRange(28, 29)).toEqual({
      from: 29,
      to: 29,
      uploadedAt: 0,
    });
  });

  it("nothing new", () => {
    expect(newRange(29, 29)).toBeUndefined();
  });

  it("newest upload in the range", () => {
    const chapters = [28, 29, 29.5, 30, 32].map((n, i) =>
      chapter(n, [1, 5, 7, 6, 9][i]),
    );
    expect(newRange(28, 30, chapters)?.uploadedAt).toBe(7);
  });
});

describe("chapterLabel", () => {
  it("labels", () => {
    expect(chapterLabel(29, 29)).toBe("Chapter 29");
    expect(chapterLabel(114, 116)).toBe("Chapters 114–116");
  });
});

describe("postOrder", () => {
  it("undated last", () => {
    const shown = postOrder([manga(1, 0), manga(2, 5), manga(3, 3)]);
    expect(shown.map((m) => m.key)).toEqual(["1", "3", "2"]);
  });

  it("cap keeps the newest", () => {
    const list = Array.from({ length: 25 }, (_, i) => manga(i, i + 1));
    expect(postOrder(list, 20).map((m) => m.key)).toEqual(
      Array.from({ length: 20 }, (_, i) => mangaKey("anilist", i + 5)),
    );
  });
});

describe("newestFirst", () => {
  it("sorts the newest first and undated last", () => {
    const keys = [0, 1_700_000_000_000, 1_800_000_000_000].map(newestFirst);
    expect([...keys].sort()).toEqual([keys[2], keys[1], keys[0]]);
  });
});

describe("summaryBody", () => {
  it("names the first three, then counts the rest", () => {
    const names = ["A", "B", "C", "D", "E"];
    expect(summaryBody(names)).toBe("A, B, C and 2 more");
    expect(summaryBody(names.slice(0, 2))).toBe("A, B");
  });
});

describe("newRange on a page that numbers on from a prequel", () => {
  it("dates the news by the source's numbers past the offset", () => {
    const list = [chapter(121, 300), chapter(120, 200), chapter(39, 999)];
    expect(newRange(38, 40, list, 81)).toEqual({
      from: 39,
      to: 40,
      uploadedAt: 300,
    });
  });
});
