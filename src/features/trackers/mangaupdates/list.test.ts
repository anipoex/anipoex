import { beforeEach, describe, expect, it, mock } from "bun:test";
import { MediaListStatus, ScoreFormat } from "@/graphql/types.generated";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));

const {
  fromRating,
  listOf,
  readListed,
  readRating,
  removeListed,
  saveListed,
  saveRating,
  statusOf,
  toRating,
} = await import("./list");
const { resetTrackerRequests } = await import("../utils/request");

let calls: { path: string; method?: string; body: unknown }[] = [];
const answering = (...answers: Response[]) =>
  (async (url: string, init: RequestInit) => {
    calls.push({
      path: new URL(url).pathname,
      method: init.method,
      body: init.body && JSON.parse(String(init.body)),
    });
    return answers.shift() ?? new Response("");
  }) as unknown as typeof fetch;

beforeEach(() => {
  calls = [];
  resetTrackerRequests();
});

describe("statuses", () => {
  it("maps each status to a list and back", () => {
    const pairs = [
      [MediaListStatus.Current, "read"],
      [MediaListStatus.Planning, "wish"],
      [MediaListStatus.Completed, "complete"],
      [MediaListStatus.Dropped, "unfinished"],
      [MediaListStatus.Paused, "hold"],
    ] as const;
    for (const [status, list] of pairs) {
      expect(listOf(status)).toBe(list);
      expect(statusOf(list)).toBe(status);
    }
    expect(listOf(MediaListStatus.Repeating)).toBe("read");
  });
});

describe("toRating", () => {
  it("reads every score format as 0 to 10 with one decimal", () => {
    expect(toRating(85, ScoreFormat.Point_100)).toBe(8.5);
    expect(toRating(8.7, ScoreFormat.Point_10Decimal)).toBe(8.7);
    expect(toRating(9, ScoreFormat.Point_10)).toBe(9);
    expect(toRating(4, ScoreFormat.Point_5)).toBe(8);
    expect(toRating(2, ScoreFormat.Point_3)).toBe(6.7);
    expect(toRating(0, ScoreFormat.Point_100)).toBe(0);
  });
});

describe("fromRating", () => {
  it("reads a rating in the viewer's format", () => {
    expect(fromRating(8.5, ScoreFormat.Point_100)).toBe(85);
    expect(fromRating(8.7, ScoreFormat.Point_10Decimal)).toBe(8.7);
    expect(fromRating(8, ScoreFormat.Point_5)).toBe(4);
    expect(fromRating(0, ScoreFormat.Point_3)).toBe(0);
    // Rounded to 0 it would clear the score.
    expect(fromRating(1, ScoreFormat.Point_3)).toBe(1);
  });
});

it("reads the rating, 0 when there is none", async () => {
  expect(
    await readRating("t", "9", answering(Response.json({ rating: 9 }))),
  ).toBe(9);
  expect(calls[0]?.path).toBe("/v1/series/9/rating");
  resetTrackerRequests();
  expect(
    await readRating("t", "9", answering(new Response("", { status: 404 }))),
  ).toBe(0);
});

describe("readListed", () => {
  it("reads the list, chapter and volume", async () => {
    const raw = {
      series: { id: 9 },
      list_id: 0,
      list_type: "read",
      status: { chapter: 12, volume: 2 },
    };
    expect(await readListed("t", "9", answering(Response.json(raw)))).toEqual({
      listId: 0,
      list: "read",
      chapter: 12,
      volume: 2,
    });
    expect(calls[0]?.path).toBe("/v1/lists/series/9");
  });

  it("reads a custom list by its type", async () => {
    const raw = { series: { id: 9 }, list_id: 101, list_type: "hold" };
    expect(
      await readListed("t", "9", answering(Response.json(raw))),
    ).toMatchObject({ listId: 101, list: "hold", chapter: 0 });
  });

  it("is null when the series is in no list, and throws on any other error", async () => {
    const answer = (status: number) => answering(new Response("", { status }));
    expect(await readListed("t", "9", answer(404))).toBeNull();
    await expect(readListed("t", "9", answer(500))).rejects.toThrow("500");
    await expect(readListed("t", "../x", answer(200))).rejects.toThrow("id");
  });
});

describe("saveListed", () => {
  const listed = { listId: 0, list: "read", chapter: 5 } as const;

  it("adds a series that is in no list", async () => {
    await saveListed("t", "9", { list: "wish", chapter: 0 }, null, answering());
    expect(calls).toEqual([
      {
        path: "/v1/lists/series",
        method: "POST",
        body: [{ series: { id: 9 }, list_id: 1, status: { chapter: 0 } }],
      },
    ]);
  });

  it("moves it to the other list and keeps its volume", async () => {
    await saveListed(
      "t",
      "9",
      { list: "complete", chapter: 6 },
      { ...listed, volume: 2 },
      answering(),
    );
    expect(calls).toEqual([
      {
        path: "/v1/lists/series/update",
        method: "POST",
        body: [
          { series: { id: 9 }, list_id: 2, status: { chapter: 6, volume: 2 } },
        ],
      },
    ]);
  });

  it("leaves it in a custom list of the same kind", async () => {
    await saveListed(
      "t",
      "9",
      { list: "read", chapter: 6 },
      { ...listed, listId: 101 },
      answering(),
    );
    expect(calls[0]?.body).toMatchObject([{ list_id: 101 }]);
  });

  it("sends nothing when nothing differs", async () => {
    await saveListed("t", "9", { list: "read", chapter: 5 }, listed);
    expect(calls).toHaveLength(0);
  });
});

it("removes the series from its list", async () => {
  await removeListed("t", "9", answering());
  expect(calls).toEqual([
    { path: "/v1/lists/series/delete", method: "POST", body: [9] },
  ]);
});

describe("saveRating", () => {
  it("sets it, and clears it at 0", async () => {
    await saveRating("t", "9", 8.5, answering());
    await saveRating("t", "9", 0, answering());
    expect(calls).toEqual([
      { path: "/v1/series/9/rating", method: "PUT", body: { rating: 8.5 } },
      { path: "/v1/series/9/rating", method: "DELETE", body: undefined },
    ]);
  });

  it("counts clearing a rating that isn't there as done", async () => {
    const missing = () => answering(new Response("", { status: 404 }));
    await saveRating("t", "9", 0, missing());
    await expect(saveRating("t", "9", 5, missing())).rejects.toThrow("404");
  });
});
