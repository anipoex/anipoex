import { describe, expect, it, mock } from "bun:test";
import { ScoreFormat } from "@/graphql/types.generated";
import { fromSiteScore, toSiteScore } from "./score";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
const { mangaupdatesTracker } = await import("../mangaupdates/tracker");

describe("toSiteScore", () => {
  it("reads every score format as 0 to 10 with one decimal", () => {
    expect(toSiteScore(mangaupdatesTracker, 85, ScoreFormat.Point_100)).toBe(
      8.5,
    );
    expect(
      toSiteScore(mangaupdatesTracker, 8.7, ScoreFormat.Point_10Decimal),
    ).toBe(8.7);
    expect(toSiteScore(mangaupdatesTracker, 9, ScoreFormat.Point_10)).toBe(9);
    expect(toSiteScore(mangaupdatesTracker, 4, ScoreFormat.Point_5)).toBe(8);
    expect(toSiteScore(mangaupdatesTracker, 2, ScoreFormat.Point_3)).toBe(6.7);
    expect(toSiteScore(mangaupdatesTracker, 0, ScoreFormat.Point_100)).toBe(0);
  });
});

describe("fromSiteScore", () => {
  it("reads a rating in the viewer's format", () => {
    expect(fromSiteScore(mangaupdatesTracker, 8.5, ScoreFormat.Point_100)).toBe(
      85,
    );
    expect(
      fromSiteScore(mangaupdatesTracker, 8.7, ScoreFormat.Point_10Decimal),
    ).toBe(8.7);
    expect(fromSiteScore(mangaupdatesTracker, 8, ScoreFormat.Point_5)).toBe(4);
    expect(fromSiteScore(mangaupdatesTracker, 0, ScoreFormat.Point_3)).toBe(0);
    // Rounded to 0 it would clear the score.
    expect(fromSiteScore(mangaupdatesTracker, 1, ScoreFormat.Point_3)).toBe(1);
  });
});
