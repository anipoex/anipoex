import { describe, expect, test } from "bun:test";
import {
  MediaFormat,
  MediaListStatus,
  ScoreFormat,
} from "@/graphql/types.generated";
import {
  type CachedRecommendations,
  MAX_PICKS,
  type Pick,
  type PickEntry,
  pickCandidates,
  picksKey,
  rankSuggestions,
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

describe("pickCandidates", () => {
  test("orders the read ones last read first, up to fifty", () => {
    const entries = Array.from({ length: 60 }, (_, i) => entry(i + 1, i));
    const picks = ids(pickCandidates(entries, ScoreFormat.Point_10));
    expect(picks).toHaveLength(50);
    expect(picks.slice(0, 3)).toEqual([60, 59, 58]);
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
    expect(
      ids(pickCandidates(entries, ScoreFormat.Point_10)).sort((a, b) => a - b),
    ).toEqual([1, 2, 3]);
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
      const picks = pickCandidates(entries, format);
      expect(ids(picks)).not.toContain(20);
      expect(ids(picks)).toContain(21);
    }
  });

  test("weighs a high score by the scale and an unscored one as 0.8", () => {
    const picks = pickCandidates(
      [entry(1, 1, { score: 90 }), entry(2, 2)],
      ScoreFormat.Point_100,
    );
    expect(picks).toEqual([
      { id: 1, title: "Manga 1", score: 90, weight: 0.9 },
      { id: 2, title: "Manga 2", score: 0, weight: 0.8 },
    ]);
  });

  test("ignores scores until the format is known", () => {
    const picks = pickCandidates([entry(1, 1, { score: 3 })], null);
    expect(picks).toEqual([{ id: 1, title: "Manga 1", score: 0, weight: 0.8 }]);
  });

  test("counts a manga in a custom list once", () => {
    expect(
      ids(pickCandidates([entry(1, 2), entry(1, 2)], ScoreFormat.Point_10)),
    ).toEqual([1]);
  });

  test("is empty with nothing read", () => {
    // A new account, or signed out: no list and no score format.
    expect(pickCandidates([], undefined)).toEqual([]);
    expect(
      pickCandidates(
        [null, entry(1, 1, { progress: 0 })],
        ScoreFormat.Point_10,
      ),
    ).toEqual([]);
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

/** One candidate's cached detail per list; `null` is a detail not cached. */
const details = (...lists: (ReturnType<typeof rec>[] | null)[]) =>
  lists.map((nodes) =>
    nodes ? { recommendations: { nodes } } : null,
  ) as unknown as CachedRecommendations[];

const order = (items: ReturnType<typeof rankSuggestions>) =>
  items.map((item) => item.media.id);

describe("rankSuggestions", () => {
  test("ranks by votes times the pick's weight", () => {
    const data = details([rec(100, 10)], [rec(200, 10)]);
    expect(order(rankSuggestions([pick(1), pick(2, 1, 10)], data))).toEqual([
      200, 100,
    ]);
  });

  test("sums a manga suggested by two picks, naming the one giving most", () => {
    const data = details([rec(100, 30), rec(300, 20)], [rec(300, 25)]);
    const items = rankSuggestions([pick(1), pick(2)], data);
    expect(order(items)).toEqual([300, 100]);
    expect(items[0]).toMatchObject({ votes: 25, because: { id: 2 } });
  });

  test("drops what is on the list, adult, a novel or voted down", () => {
    const data = details([
      rec(100, 10, {
        mediaListEntry: { id: 1, status: MediaListStatus.Planning },
      }),
      rec(200, 10, { isAdult: true }),
      { ...rec(300, 10), mediaRecommendation: null } as never,
      rec(400, 10),
      rec(500, 10, { format: MediaFormat.Novel }),
      rec(600, 0),
      rec(700, -3),
    ]);
    expect(order(rankSuggestions([pick(1)], data))).toEqual([400]);
  });

  test("breaks a tie by weighted score, then id", () => {
    const data = details([
      rec(300, 10),
      rec(200, 10, { weightedScore: 80 }),
      rec(100, 10),
    ]);
    expect(order(rankSuggestions([pick(1)], data))).toEqual([200, 100, 300]);
  });

  test("is empty without cached details", () => {
    expect(rankSuggestions([pick(1)], [undefined])).toEqual([]);
    expect(rankSuggestions([pick(1)], details(null))).toEqual([]);
  });

  test("skips candidates without a cached detail for the next ones", () => {
    const picks = [1, 2, 3].map((id) => pick(id));
    const data = details(null, [rec(200, 5)], [rec(300, 9)]);
    const items = rankSuggestions(picks, data);
    expect(order(items)).toEqual([300, 200]);
    expect(items[1]?.because.id).toBe(2);
  });

  test("takes at most ten picks with details", () => {
    const picks = Array.from({ length: MAX_PICKS + 2 }, (_, i) => pick(i + 1));
    const data = details(...picks.map((p) => [rec(1000 + p.id, 10)]));
    const items = rankSuggestions(picks, data);
    expect(items).toHaveLength(MAX_PICKS);
    expect(order(items)).not.toContain(1000 + MAX_PICKS + 1);
  });
});

describe("picksKey", () => {
  test("changes with what a pick shows, not with the array", () => {
    expect(picksKey([pick(1)])).toBe(picksKey([pick(1)]));
    expect(picksKey([pick(1)])).not.toBe(picksKey([pick(1, 0.9, 9)]));
  });
});
