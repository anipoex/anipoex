import { describe, expect, test } from "bun:test";
import { recommendedList } from "./recommended-list";

const m = (...ids: number[]) => ids.map((id) => ({ id }));
const ids = (list: { id: number }[]) => list.map((x) => x.id);

describe("recommendedList", () => {
  test("shows the ranked ones as they are without results", () => {
    const ranked = m(3, 1, 2);
    expect(recommendedList(ranked, undefined, true)).toBe(ranked);
  });

  test("puts AniList's results back in rank order", () => {
    expect(ids(recommendedList(m(3, 1, 2), m(1, 2, 3), true))).toEqual([
      3, 1, 2,
    ]);
  });

  test("keeps AniList's order for a picked sort", () => {
    expect(ids(recommendedList(m(3, 1, 2), m(2, 3), false))).toEqual([2, 3]);
  });

  test("leaves out a result no longer ranked", () => {
    expect(ids(recommendedList(m(3, 1), m(1, 2, 3), true))).toEqual([3, 1]);
  });
});
