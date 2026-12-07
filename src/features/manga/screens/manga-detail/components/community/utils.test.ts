import { expect, test } from "bun:test";
import { MediaListStatus, MediaRankType } from "@/graphql/types.generated";
import { roundTo100, toCommunity } from "./utils";

const media = {
  weightedScore: 72,
  popularity: 120_400,
  favourites: 0,
  rankings: [
    { id: 1, rank: 40, type: MediaRankType.Popular, allTime: true },
    { id: 2, rank: 3, type: MediaRankType.Rated, allTime: false },
  ],
  stats: {
    statusDistribution: [
      { status: MediaListStatus.Planning, amount: 300 },
      { status: MediaListStatus.Current, amount: 696 },
      { status: MediaListStatus.Dropped, amount: 4 },
    ],
  },
  reviews: {
    nodes: [
      {
        id: 9,
        summary: "Good",
        score: 80,
        rating: 12,
        siteUrl: "https://example.com/review/9",
        user: { id: 1, name: "user_a" },
      },
      { id: 10, summary: "No link", siteUrl: null },
    ],
  },
};

test("stats skip what's missing and wear the cover's badges", () => {
  const { stats } = toCommunity(media);
  expect(stats.map((s) => s.value)).toEqual(["72%", "120k", "#40"]);
  expect(stats[0]?.badge).toMatchObject({ color: "warning", label: "72%" });
  expect(stats[2]).toMatchObject({
    label: "Most popular",
    note: "#40 of all time on AniList",
  });
  expect(stats[1]?.spoken).toBe(
    "120 thousand members, have it on an AniList list",
  );
});

test("favourites come last, with no badge", () => {
  const { stats } = toCommunity({ ...media, favourites: 1500 });
  expect(stats.at(-1)).toMatchObject({ value: "1.5k", label: "Favourites" });
  expect(stats.at(-1)?.badge).toBeUndefined();
});

test("the bar keeps AniList's order and rounds tiny shares", () => {
  const { distribution, distributionLabel } = toCommunity(media);
  expect(distribution.map((s) => s.status)).toEqual([
    MediaListStatus.Current,
    MediaListStatus.Planning,
    MediaListStatus.Dropped,
  ]);
  expect(distributionLabel).toBe("Reading 70%, Planning 30%, Dropped <1%");
});

test("reviews need a link", () => {
  expect(toCommunity(media).reviews.map((r) => r.id)).toEqual([9]);
  expect(toCommunity(undefined).stats).toEqual([]);
});

test("ranks past 100 hide, as on the cards", () => {
  const far = {
    rankings: [{ id: 3, rank: 150, type: MediaRankType.Rated, allTime: true }],
  };
  expect(toCommunity(far).stats).toEqual([]);
});

test("percentages add up to 100", () => {
  expect(roundTo100([33.3, 33.3, 33.4])).toEqual([33, 33, 34]);
  expect(roundTo100([12.5, 12.5, 75])).toEqual([13, 12, 75]);
  expect(roundTo100([99.6, 0.4])).toEqual([100, 0]);
});
