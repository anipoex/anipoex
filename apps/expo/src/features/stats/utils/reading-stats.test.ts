import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  addDays,
  chaptersOf,
  chaptersSince,
  isRead,
  lastDays,
  longestRun,
  type Read,
  streak,
  streakLabel,
  updatedLabel,
  weekStart,
  windowStart,
} from "./reading-stats";

// Wednesday, Dec 2 2026, 18:00 on the device's clock
const NOW = new Date(2026, 11, 2, 18);
const at = (daysAgo: number, hour = 12, chapters = 1): Read => [
  new Date(2026, 11, 2 - daysAgo, hour).getTime() / 1000,
  chapters,
  daysAgo * 100 + hour,
];
const FROM = addDays(NOW, -60).getTime() / 1000;

describe("chaptersOf", () => {
  test("counts a range, a single chapter and none", () => {
    expect(chaptersOf("40 - 46")).toBe(7);
    expect(chaptersOf("46")).toBe(1);
    expect(chaptersOf(null)).toBe(0);
    expect(chaptersOf("")).toBe(0);
  });

  test("a read has progress, a reread too, or completes", () => {
    expect(isRead({ status: "read chapter", progress: "4" })).toBe(true);
    expect(isRead({ status: "reread chapter", progress: "4" })).toBe(true);
    expect(isRead({ status: "completed", progress: null })).toBe(true);
    expect(isRead({ status: "plans to read", progress: null })).toBe(false);
    // A read whose progress has no chapter number reads nothing
    expect(isRead({ status: "read chapter", progress: "?" })).toBe(false);
  });
});

describe("streak", () => {
  test("counts back from today", () => {
    const reads = [at(0), at(1), at(2), at(4)];
    expect(streak(reads, NOW, FROM)).toEqual({
      count: 3,
      end: new Date(2026, 10, 29).getTime() / 1000,
      final: true,
    });
  });

  test("keeps yesterday's streak while today is empty", () => {
    expect(streak([at(1), at(2)], NOW, FROM).count).toBe(2);
  });

  test("ends on a day with no read", () => {
    expect(streak([at(2), at(3)], NOW, FROM).count).toBe(0);
  });

  test("counts local days: two reads on one day are one", () => {
    expect(streak([at(0, 1), at(0, 23), at(1, 0)], NOW, FROM).count).toBe(2);
  });

  test("isn't final while it runs into what wasn't fetched", () => {
    const from = addDays(NOW, -1).getTime() / 1000;
    const stats = streak([at(0), at(1)], NOW, from);
    expect(stats).toMatchObject({ count: 2, final: false });
    expect(streakLabel(stats)).toBe("2+ days");
    expect(streakLabel({ count: 1, final: false })).toBe("1+ days");
    expect(streakLabel({ count: 1, final: true })).toBe("1 day");
  });
});

test("lastDays marks each of the last days, oldest first", () => {
  const days = lastDays([at(0), at(13), at(20)], NOW);
  expect(days).toHaveLength(14);
  expect(days[0]).toBe(true);
  expect(days[13]).toBe(true);
  expect(days.filter(Boolean)).toHaveLength(2);
});

describe("weeks", () => {
  test("start on Monday", () => {
    expect(weekStart(NOW)).toEqual(new Date(2026, 10, 30));
    expect(weekStart(new Date(2026, 10, 29, 23))).toEqual(
      new Date(2026, 10, 23),
    );
  });

  test("this week's chapters start on Monday", () => {
    const reads = [at(0, 12, 7), at(2, 0, 3), at(3, 23, 5)];
    expect(chaptersSince(reads, weekStart(NOW))).toBe(10);
  });

  test("Home reads 14 days, Stats 56, both to local midnight", () => {
    expect(windowStart(NOW, false)).toEqual(new Date(2026, 10, 19));
    expect(windowStart(NOW, true)).toEqual(new Date(2026, 9, 8));
  });
});

test("an update reads as time ago within a day, then Yesterday by local day", () => {
  const sec = (day: number, hour: number) =>
    new Date(2026, 11, 2 - day, hour).getTime() / 1000;
  const now = NOW.getTime();
  expect(updatedLabel(sec(1, 20), now).short).not.toBe("Yesterday");
  expect(updatedLabel(sec(1, 1), now).short).toBe("Yesterday");
  expect(updatedLabel(sec(2, 23), now).short).toBe("Nov 30");
});

test("the longest run counts days in a row among the reads", () => {
  expect(longestRun([])).toBe(0);
  expect(longestRun([at(0), at(1), at(5), at(6, 1), at(6, 23), at(7)])).toBe(3);
});

describe("across a daylight-saving change", () => {
  const zone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/New_York";
  });
  afterAll(() => {
    process.env.TZ = zone;
  });

  test("days and weeks stay on the local calendar", () => {
    // Clocks went back on Sunday, Nov 1 2026: that day had 25 hours
    const now = new Date(2026, 10, 3, 9);
    const reads: Read[] = [
      [new Date(2026, 10, 1, 23, 30).getTime() / 1000, 2, 1],
      [new Date(2026, 10, 2, 0, 30).getTime() / 1000, 3, 2],
      [new Date(2026, 10, 3, 8).getTime() / 1000, 4, 3],
    ];
    expect(new Date(2026, 10, 2).getTimezoneOffset()).not.toBe(
      new Date(2026, 9, 31).getTimezoneOffset(),
    );
    expect(chaptersSince(reads, weekStart(now))).toBe(7);
    expect(longestRun(reads)).toBe(3);
    expect(streak(reads, now, 0).count).toBe(3);
    expect(lastDays(reads, now).slice(-3)).toEqual([true, true, true]);
  });
});
