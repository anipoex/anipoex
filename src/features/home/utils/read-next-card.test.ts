import { describe, expect, test } from "bun:test";
import { MediaRankType, ScoreFormat } from "@/graphql/types.generated";
import {
  becauseLabel,
  cardLabel,
  compactCount,
  rankLabel,
  scoreBand,
} from "./read-next-card";

describe("scoreBand", () => {
  test("cuts at AniList's 60 and 75", () => {
    expect([59, 60, 74, 75].map(scoreBand)).toEqual([
      "destructive",
      "warning",
      "warning",
      "success",
    ]);
  });
});

describe("compactCount", () => {
  test("rounds down to one decimal under ten, whole above", () => {
    expect(
      [950, 1_000, 1_299, 12_900, 120_400, 1_250_000].map(compactCount),
    ).toEqual(["950", "1k", "1.2k", "12k", "120k", "1.2M"]);
  });
});

describe("rankLabel", () => {
  test("names the top 100 only", () => {
    expect(rankLabel({ rank: 12, type: MediaRankType.Rated })).toBe(
      "#12 top rated",
    );
    expect(rankLabel({ rank: 100, type: MediaRankType.Popular })).toBe(
      "#100 most popular",
    );
    expect(rankLabel({ rank: 101, type: MediaRankType.Rated })).toBeUndefined();
    expect(rankLabel(null)).toBeUndefined();
  });
});

describe("becauseLabel", () => {
  const pick = { id: 1, weight: 1, title: "Title A" };

  test("quotes the user's score in their format", () => {
    expect(
      becauseLabel({ ...pick, score: 8.5 }, 12, ScoreFormat.Point_10Decimal),
    ).toBe("You gave Title A an 8.5 · 12 agree");
  });

  test("says a or an as the number sounds", () => {
    const gave = (score: number) =>
      becauseLabel({ ...pick, score }, 1, ScoreFormat.Point_100);
    expect([9, 11, 18, 80, 100, 110].map(gave)).toEqual(
      ["a 9", "an 11", "an 18", "an 80", "a 100", "a 110"].map(
        (s) => `You gave Title A ${s} · 1 agree`,
      ),
    );
  });

  test("falls back to having read it", () => {
    expect(becauseLabel({ ...pick, score: 0 }, 3, ScoreFormat.Point_10)).toBe(
      "Because you read Title A · 3 agree",
    );
  });
});

describe("cardLabel", () => {
  test("reads every value it has, the why last", () => {
    expect(
      cardLabel("Title B", {
        why: "Because you read Title A · 3 agree",
        score: 81,
        members: "12k members",
      }),
    ).toBe(
      "Title B, score 81 percent, 12k members, Because you read Title A · 3 agree",
    );
  });
});
