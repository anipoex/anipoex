import { describe, expect, test } from "bun:test";
import { MediaRankType } from "@/graphql/types.generated";
import {
  bestRanking,
  communityBadges,
  compactCount,
  rankFits,
  rankLabel,
  scoreBand,
} from "./community-stats";

const rank = (value: number, type: MediaRankType, allTime = true) => ({
  __typename: "MediaRank" as const,
  id: value,
  rank: value,
  type,
  allTime,
});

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

describe("bestRanking", () => {
  test("takes the lowest all-time rank", () => {
    expect(
      bestRanking([
        rank(40, MediaRankType.Popular),
        rank(12, MediaRankType.Rated),
        rank(3, MediaRankType.Rated, false),
      ]),
    ).toEqual({ rank: 12, type: MediaRankType.Rated });
  });

  test("prefers rated on a tie", () => {
    expect(
      bestRanking([
        rank(5, MediaRankType.Popular),
        rank(5, MediaRankType.Rated),
      ]),
    ).toEqual({ rank: 5, type: MediaRankType.Rated });
  });

  test("is null without an all-time rank", () => {
    expect(bestRanking([rank(1, MediaRankType.Rated, false), null])).toBeNull();
    expect(bestRanking(null)).toBeNull();
  });
});

describe("communityBadges", () => {
  test("scores in its band, ranks the top 100, counts members", () => {
    expect(
      communityBadges({
        weightedScore: 84,
        popularity: 290_400,
        rankings: [rank(2, MediaRankType.Popular)],
      }),
    ).toEqual({
      rank: { label: "#2", type: MediaRankType.Popular },
      score: { color: "success", label: "84%" },
      members: "290k",
      spoken: "number 2 most popular, score 84 percent, 290 thousand members",
    });
  });

  test("drops the % when compact, and a rank past 100", () => {
    const badges = communityBadges(
      {
        weightedScore: 61,
        popularity: 1_250_000,
        rankings: [rank(233, MediaRankType.Rated)],
      },
      true,
    );
    expect(badges.rank).toBeUndefined();
    expect(badges.score).toEqual({ color: "warning", label: "61" });
    expect(badges.spoken).toBe("score 61 percent, 1.2 million members");
  });

  test("greys an unscored one and leaves out missing members", () => {
    expect(
      communityBadges({ weightedScore: null, popularity: 0, rankings: null }),
    ).toEqual({
      rank: undefined,
      score: { color: "secondary", label: "–" },
      members: undefined,
      spoken: "no score",
    });
  });
});

describe("rankFits", () => {
  const metrics = { padding: 12, char: 6.5, icon: 12, inset: 8 };

  test("drops a two-digit rank beside the score on a narrow cover", () => {
    expect(rankFits(95, "#2", "84", metrics)).toBe(true);
    expect(rankFits(95, "#84", "84", metrics)).toBe(false);
    expect(rankFits(120, "#84", "84%", metrics)).toBe(true);
  });
});
