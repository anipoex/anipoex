import { describe, expect, test } from "bun:test";
import {
  MediaListStatus,
  MediaRankType,
  ScoreFormat,
} from "@/graphql/types.generated";
import type { ReadNextQuery } from "../graphql/read-next.generated";
import {
  bestRanking,
  type Pick,
  type PickEntry,
  picksKey,
  rankSuggestions,
  readNextPicks,
  readNextVariables,
} from "./read-next";

const entry = (
  id: number,
  updatedAt: number,
  extra: Partial<PickEntry> = {},
): PickEntry => ({
  status: MediaListStatus.Current,
  progress: 3,
  updatedAt,
  score: 0,
  media: { id, title: { userPreferred: `Manga ${id}` } },
  ...extra,
});

const ids = (picks: Pick[]) => picks.map((pick) => pick.id);

describe("readNextPicks", () => {
  test("takes the ten read last, in id order", () => {
    const entries = Array.from({ length: 12 }, (_, i) => entry(i + 1, i));
    expect(ids(readNextPicks(entries, ScoreFormat.Point_10))).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  test("counts Reading, Rereading and Completed with chapters read", () => {
    const entries = [
      entry(1, 1),
      entry(2, 1, { status: MediaListStatus.Repeating }),
      entry(3, 1, { status: MediaListStatus.Completed }),
      entry(4, 1, { status: MediaListStatus.Planning }),
      entry(5, 1, { status: MediaListStatus.Paused }),
      entry(6, 1, { status: MediaListStatus.Dropped }),
      entry(7, 1, { progress: 0 }),
      entry(8, 1, { progress: null }),
    ];
    expect(ids(readNextPicks(entries, ScoreFormat.Point_10))).toEqual([
      1, 2, 3,
    ]);
  });

  test("leaves a low score out and puts a high one first", () => {
    const cases: [ScoreFormat, number, number][] = [
      [ScoreFormat.Point_100, 79, 80],
      [ScoreFormat.Point_10Decimal, 7.9, 8],
      [ScoreFormat.Point_10, 7, 8],
      [ScoreFormat.Point_5, 3, 4],
      [ScoreFormat.Point_3, 2, 3],
    ];
    for (const [format, low, high] of cases) {
      const entries = [
        ...Array.from({ length: 10 }, (_, i) => entry(i + 1, 100 + i)),
        entry(20, 1, { score: low }),
        entry(21, 0, { score: high }),
      ];
      const picks = readNextPicks(entries, format);
      expect(ids(picks)).not.toContain(20);
      expect(ids(picks)).toContain(21);
    }
  });

  test("weighs a high score by the scale and an unscored one as 0.8", () => {
    const picks = readNextPicks(
      [entry(1, 1, { score: 90 }), entry(2, 2)],
      ScoreFormat.Point_100,
    );
    expect(picks).toEqual([
      { id: 1, title: "Manga 1", score: 90, weight: 0.9 },
      { id: 2, title: "Manga 2", score: 0, weight: 0.8 },
    ]);
  });

  test("ignores scores until the format is known", () => {
    const picks = readNextPicks([entry(1, 1, { score: 3 })], null);
    expect(picks).toEqual([{ id: 1, title: "Manga 1", score: 0, weight: 0.8 }]);
  });

  test("counts a manga in a custom list once", () => {
    expect(
      ids(readNextPicks([entry(1, 2), entry(1, 2)], ScoreFormat.Point_10)),
    ).toEqual([1]);
  });

  test("is empty with nothing read", () => {
    // A new account, or signed out: no list and no score format.
    expect(readNextPicks([], undefined)).toEqual([]);
    expect(
      readNextPicks([null, entry(1, 1, { progress: 0 })], ScoreFormat.Point_10),
    ).toEqual([]);
  });
});

describe("readNextVariables", () => {
  test("gives each id its block", () => {
    const variables = readNextVariables([5, 6]);
    expect(variables).toMatchObject({ m0: 5, has0: true, m1: 6, has1: true });
  });

  test("turns off the blocks past the picks, never one without an id", () => {
    const variables = readNextVariables([5]) as Record<string, unknown>;
    for (let i = 1; i < 10; i++) {
      expect(variables[`has${i}`]).toBe(false);
      expect(variables[`m${i}`]).toBeNull();
    }
  });
});

const pick = (id: number, weight = 0.8, score = 0): Pick => ({
  id,
  title: `Manga ${id}`,
  score,
  weight,
});

const rec = (
  id: number,
  rating: number,
  extra: Record<string, unknown> = {},
) => ({
  __typename: "Recommendation",
  id: id * 1000 + rating,
  rating,
  mediaRecommendation: {
    __typename: "Media",
    id,
    isAdult: false,
    weightedScore: 70,
    mediaListEntry: null,
    ...extra,
  },
});

const blocks = (...lists: ReturnType<typeof rec>[][]) =>
  Object.fromEntries(
    lists.map((recommendations, i) => [
      `p${i}`,
      { __typename: "Page", recommendations },
    ]),
  ) as unknown as ReadNextQuery;

const order = (items: ReturnType<typeof rankSuggestions>) =>
  items.map((item) => item.media.id);

describe("rankSuggestions", () => {
  test("ranks by votes times the pick's weight", () => {
    const data = blocks([rec(100, 10)], [rec(200, 10)]);
    expect(order(rankSuggestions([pick(1), pick(2, 1, 10)], data))).toEqual([
      200, 100,
    ]);
  });

  test("sums a manga suggested by two picks, naming the one giving most", () => {
    const data = blocks([rec(100, 30), rec(300, 20)], [rec(300, 25)]);
    const items = rankSuggestions([pick(1), pick(2)], data);
    expect(order(items)).toEqual([300, 100]);
    expect(items[0]).toMatchObject({ votes: 25, because: { id: 2 } });
  });

  test("drops what is on the list or adult", () => {
    const data = blocks([
      rec(100, 10, {
        mediaListEntry: { id: 1, status: MediaListStatus.Planning },
      }),
      rec(200, 10, { isAdult: true }),
      { ...rec(300, 10), mediaRecommendation: null } as never,
      rec(400, 10),
    ]);
    expect(order(rankSuggestions([pick(1)], data))).toEqual([400]);
  });

  test("keeps a listed one when asked, so its ids stay put", () => {
    const data = blocks([
      rec(100, 10, {
        mediaListEntry: { id: 1, status: MediaListStatus.Planning },
      }),
      rec(400, 5),
    ]);
    expect(order(rankSuggestions([pick(1)], data, true))).toEqual([100, 400]);
  });

  test("breaks a tie by weighted score, then id", () => {
    const data = blocks([
      rec(300, 10),
      rec(200, 10, { weightedScore: 80 }),
      rec(100, 10),
    ]);
    expect(order(rankSuggestions([pick(1)], data))).toEqual([200, 100, 300]);
  });

  test("is empty without data", () => {
    expect(rankSuggestions([pick(1)], undefined)).toEqual([]);
  });
});

describe("bestRanking", () => {
  const rank = (value: number, type: MediaRankType, allTime = true) => ({
    __typename: "MediaRank" as const,
    id: value,
    rank: value,
    type,
    allTime,
    context: `${type} ${value}`,
  });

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

describe("picksKey", () => {
  test("changes with what a pick shows, not with the array", () => {
    expect(picksKey([pick(1)])).toBe(picksKey([pick(1)]));
    expect(picksKey([pick(1)])).not.toBe(picksKey([pick(1, 0.9, 9)]));
  });
});
