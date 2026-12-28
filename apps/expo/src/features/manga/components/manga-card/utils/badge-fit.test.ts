import { describe, expect, test } from "bun:test";
import { badgeWidth, fitRank, fitsBeside } from "./badge-fit";

const M = { padding: 4, icon: 11, gap: 2, font: 11, inset: 8 };

describe("cover badges", () => {
  test("a label is 0.6em a character, it and the icon grown with the font size", () => {
    expect(badgeWidth([{ label: "92" }], M, 1)).toBeCloseTo(8 + 13.2);
    expect(badgeWidth([{ label: "92", icon: "star" }], M, 1.5)).toBeCloseTo(
      8 + 16.5 + 2 + 19.8,
    );
  });

  test("the rank leaves when it can't sit beside the right badge", () => {
    const rank = badgeWidth([{ label: "#1", icon: "trophy" }], M, 1);
    const score = badgeWidth([{ label: "92", icon: "star" }], M, 1);
    expect(fitsBeside(90, rank, score, M.inset)).toBe(true);
    expect(fitsBeside(80, rank, score, M.inset)).toBe(false);
    expect(fitsBeside(80, rank, 0, M.inset)).toBe(true);
    expect(fitsBeside(undefined, rank, score, M.inset)).toBe(true);
  });

  test("the rank drops its icon before it leaves", () => {
    const rank = { label: "#11", icon: "trophy" } as const;
    const room = (free: number) => (width: number) => width <= free;
    const whole = badgeWidth([rank], M, 1);
    const bare = badgeWidth([{ label: "#11" }], M, 1);
    expect(fitRank(rank, room(whole), M, 1)).toBe(rank);
    expect(fitRank(rank, room(whole - 1), M, 1)).toEqual({ label: "#11" });
    expect(fitRank(rank, room(bare - 1), M, 1)).toBeUndefined();
    expect(fitRank(undefined, room(whole), M, 1)).toBeUndefined();
  });
});
