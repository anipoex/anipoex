import { beforeEach, describe, expect, it, mock } from "bun:test";
import { mockClient } from "@/graphql/client.mock";
import { streak, windowStart } from "../utils/reading-stats";

// Not other files' users: observables in memory are shared by the run
const USER = 4071;
const DAY = 86_400;
const now = () => Math.floor(Date.now() / 1000);
let nextId = 1;
const activity = (
  daysAgo: number,
  status = "read chapter",
  progress: string | null = "3",
  id = nextId++,
) => ({
  __typename: "ListActivity",
  id,
  status,
  progress,
  createdAt: now() - Math.round(daysAgo * DAY),
});

type Activity = ReturnType<typeof activity>;
type Page = { activities: Activity[]; next: boolean };
type Asked = {
  since: number;
  until: number;
  answer: (page: Page) => void;
  /** Any other query's answer, as AniList sends it. */
  reply: (data: unknown) => void;
};
/** Each query waits until the test answers it with a page. */
const asked: Asked[] = [];
const query = ({
  variables,
}: {
  variables: { since: number; until: number };
}) =>
  new Promise((resolve) =>
    asked.push({
      ...variables,
      answer: ({ activities, next }) =>
        resolve({
          data: { Page: { pageInfo: { hasNextPage: next }, activities } },
        }),
      reply: (data) => resolve({ data }),
    }),
  );

mock.module("@/graphql/client", () => mockClient({ client: { query } }));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable() {
      return {};
    }
    set() {}
    deleteTable() {}
    getMetadata() {
      return {};
    }
    setMetadata() {}
    deleteMetadata() {}
  },
}));

const { dropUnkeyed, readingStats$, refreshGenres, refreshReads } =
  await import("./reading-stats");
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const reads = () => readingStats$[USER].reads.peek();
const savedReads = () => {
  const saved = reads();
  if (!saved) throw new Error("No reads saved");
  return saved;
};
/** Answers each query in turn with the next page, until the run ends. */
async function answer(run: Promise<void>, pages: Page[]) {
  for (const page of pages) {
    await tick();
    asked.at(-1)?.answer(page);
  }
  await run;
}

beforeEach(() => {
  asked.length = 0;
  readingStats$[USER].reads.delete();
});

describe("refreshReads", () => {
  it("stops paging once the window is in and the streak has ended", async () => {
    await answer(refreshReads(USER, false), [
      {
        activities: [
          activity(0, "read chapter", "40 - 46"),
          activity(1, "plans to read", null),
          activity(1, "completed", null),
          activity(20),
        ],
        next: true,
      },
    ]);

    expect(asked).toHaveLength(1);
    expect(reads()?.list.map(([, chapters]) => chapters)).toEqual([7, 0, 1]);
    expect(streak(reads()?.list ?? [], new Date(), reads()?.from ?? 0)).toEqual(
      expect.objectContaining({ count: 2, final: true }),
    );
  });

  it("counts a reread, with progress but another status", async () => {
    await answer(refreshReads(USER, false), [
      { activities: [activity(0, "reread chapter", "5")], next: false },
    ]);
    expect(reads()?.list).toHaveLength(1);
  });

  it("with no next page, everything since the floor is in", async () => {
    await answer(refreshReads(USER, true), [
      { activities: [activity(0), activity(1)], next: false },
    ]);

    expect(asked).toHaveLength(1);
    const weeksStart = windowStart(new Date(), true).getTime() / 1000;
    expect(reads()?.from).toBeLessThanOrEqual(weeksStart);
    expect(streak(reads()?.list ?? [], new Date(), reads()?.from ?? 0)).toEqual(
      expect.objectContaining({ count: 2, final: true }),
    );
  });

  it("pages until the 56 days are in, then 10 more for the streak at most", async () => {
    // A read every 6 hours, 50 to a page: 12.5 days a page, the streak never ends
    const pages: Activity[][] = [];
    const run = refreshReads(USER, true);
    for (let i = 0; i < asked.length; i++) {
      pages.push(
        Array.from({ length: 50 }, (_, j) => activity((i * 50 + j + 1) / 4)),
      );
      asked[i].answer({ activities: pages[i], next: true });
      await tick();
    }
    await run;

    const start = windowStart(new Date(), true).getTime() / 1000;
    const cover = Math.ceil((now() - start) / (12.5 * DAY));
    expect(asked).toHaveLength(cover + 10);
    expect(asked[1].until).toBe(pages[0][49].createdAt + 1);
    const stats = streak(reads()?.list ?? [], new Date(), reads()?.from ?? 0);
    expect(stats.final).toBe(false);
  });

  it("asks only for what's newer than the saved reads, and merges them", async () => {
    await answer(refreshReads(USER, true), [
      { activities: [activity(1, "read chapter", "4", 10)], next: false },
    ]);
    const saved = savedReads();
    readingStats$[USER].reads.at.set(Date.now() - 11 * 60_000);
    asked.length = 0;

    // AniList merged a read into activity 10 and added activity 11
    await answer(refreshReads(USER, false), [
      {
        activities: [
          activity(0, "read chapter", "7", 11),
          activity(1, "read chapter", "4 - 6", 10),
        ],
        next: false,
      },
    ]);

    expect(asked).toHaveLength(1);
    expect(asked[0].since).toBe(saved.to - DAY);
    expect(reads()?.list.map(([, chapters, id]) => [id, chapters])).toEqual([
      [11, 1],
      [10, 3],
    ]);
    // Home's 14 days never shrink Stats' 56 days
    expect(reads()?.from).toBe(saved.from);
  });

  it("after Home's 14 days, Stats asks only for the older days", async () => {
    const home = refreshReads(USER, false);
    const stats = refreshReads(USER, true);
    await tick();
    asked[0].answer({ activities: [activity(0), activity(20)], next: true });
    await home;
    const { from } = savedReads();
    await tick();

    expect(asked).toHaveLength(2);
    expect(asked[1].until).toBe(from + 1);
    asked[1].answer({ activities: [activity(70)], next: true });
    await stats;
    expect(asked).toHaveLength(2);
    expect(reads()?.list).toHaveLength(2);
  });

  it("asks a page's last second again, and steps past a full one", async () => {
    const edge = activity(1);
    const run = refreshReads(USER, true);
    await tick();
    asked[0].answer({ activities: [activity(0), edge], next: true });
    await tick();
    expect(asked[1].until).toBe(edge.createdAt + 1);
    // Another read in that second, then a full page of them
    const twin = { ...activity(1), createdAt: edge.createdAt };
    const full = Array.from({ length: 50 }, () => ({ ...twin, id: nextId++ }));
    asked[1].answer({ activities: [edge, twin, ...full.slice(2)], next: true });
    await tick();
    expect(asked[2].until).toBe(edge.createdAt);
    asked[2].answer({ activities: [], next: false });
    await run;

    expect(reads()?.list.map(([, , id]) => id)).toContain(twin.id);
  });

  it("after a break longer than the window, fetches cold instead of paging the gap", async () => {
    await answer(refreshReads(USER, true), [
      { activities: [activity(30, "read chapter", "2", 100)], next: false },
    ]);
    const saved = savedReads();
    readingStats$[USER].reads.at.set(Date.now() - 11 * 60_000);
    asked.length = 0;

    // Read elsewhere since, past Home's 14 days; the streak has ended
    await answer(refreshReads(USER, false), [
      { activities: [activity(0), activity(20)], next: true },
    ]);

    expect(asked).toHaveLength(1);
    expect(asked[0].since).toBeLessThan(saved.to - DAY);
    expect(reads()?.list).toHaveLength(2);
  });

  it("Home after Stats' days sends nothing", async () => {
    await answer(refreshReads(USER, true), [
      { activities: [activity(0)], next: false },
    ]);
    await refreshReads(USER, false);
    expect(asked).toHaveLength(1);
  });
});

describe("dropUnkeyed", () => {
  it("drops reads saved before they had ids, keeping the rest", () => {
    const genres = { at: 1, list: [] };
    const kept = { at: 1, from: 1, to: 2, list: [] };
    expect(
      dropUnkeyed({
        1: { reads: { at: 1, from: 1, list: [] } as never, genres },
        2: { reads: kept },
      }),
    ).toEqual({ 1: { genres }, 2: { reads: kept } });
  });
});

describe("refreshGenres", () => {
  it("keeps genres for 12 hours", async () => {
    readingStats$[USER].genres.set({
      at: Date.now() - 11 * 60_000,
      list: [],
      total: 10,
    });
    await refreshGenres(USER);
    expect(asked).toHaveLength(0);
  });

  it("asks again for genres saved without the total, and keeps it", async () => {
    readingStats$[USER].genres.set({ at: Date.now(), list: [] });
    const run = refreshGenres(USER);
    await tick();
    expect(asked).toHaveLength(1);
    asked[0].reply({
      User: {
        id: USER,
        statistics: {
          manga: {
            chaptersRead: 90,
            genres: [
              { genre: "Drama", chaptersRead: 20 },
              { genre: "Action", chaptersRead: 60 },
            ],
          },
        },
      },
    });
    await run;
    expect(readingStats$[USER].genres.peek()).toMatchObject({
      total: 90,
      list: [
        { genre: "Action", chapters: 60 },
        { genre: "Drama", chapters: 20 },
      ],
    });
  });

  it("waits 12 hours after an answer without statistics", async () => {
    readingStats$[USER].genres.set(undefined);
    const run = refreshGenres(USER);
    await tick();
    asked[0].reply({ User: { id: USER, statistics: null } });
    await run;
    expect(readingStats$[USER].genres.peek()?.total).toBeNull();
    await refreshGenres(USER);
    expect(asked).toHaveLength(1);
  });
});
