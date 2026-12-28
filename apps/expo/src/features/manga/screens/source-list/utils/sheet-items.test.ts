import { describe, expect, it } from "bun:test";
import { segmentOf, sheetItemKey, sheetItems } from "./sheet-items";

const src = (id: string) => ({ id, name: id, initials: "XX" });
const av = (id: string) => ({ source: src(id), suspicious: false });
const ex = (id: string) => ({
  source: src(id),
  reason: "outdated" as const,
  pinned: false,
});
const shape = (items: ReturnType<typeof sheetItems>) =>
  items.map(
    (i) =>
      `${sheetItemKey(i)}${"first" in i && i.first ? "!" : ""}${"last" in i && i.last ? "$" : ""}`,
  );

describe("sheetItems", () => {
  it("is empty when both sections are", () =>
    expect(sheetItems([], [])).toEqual([]));

  it("lists both sections with a first row each", () =>
    expect(shape(sheetItems([av("a"), av("b")], [ex("c")]))).toEqual([
      "header:available",
      "available:a!",
      "available:b$",
      "header:excluded",
      "excluded:c!$",
    ]));

  it("says no sources when only excluded has rows", () =>
    expect(shape(sheetItems([], [ex("c")]))).toEqual([
      "header:available",
      "no-sources",
      "header:excluded",
      "excluded:c!$",
    ]));

  it("drops the excluded header when nothing is excluded", () =>
    expect(shape(sheetItems([av("a")], []))).toEqual([
      "header:available",
      "available:a!$",
    ]));
});

describe("segmentOf", () => {
  // M3 rounds a row's top at index 0 and its bottom at count - 1.
  const ends = (first: boolean, last: boolean) => {
    const { index, count } = segmentOf(first, last);
    return [index === 0, index === count - 1];
  };

  it("keeps each end the row has", () => {
    expect(ends(true, true)).toEqual([true, true]);
    expect(ends(true, false)).toEqual([true, false]);
    expect(ends(false, true)).toEqual([false, true]);
    expect(ends(false, false)).toEqual([false, false]);
  });
});
