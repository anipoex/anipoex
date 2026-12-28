import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { delta, periodStats, rangeLabel, wholeAxis } from "./period";
import type { Read } from "./reading-stats";

// Thursday, Dec 10 2026, 09:00 on the device's clock
const TODAY = new Date(2026, 11, 10, 9);
let id = 0;
const read = (date: Date, chapters = 1): Read => [
  date.getTime() / 1000,
  chapters,
  ++id,
];
const on = (day: number, hour = 12, minute = 0) =>
  new Date(2026, 11, day, hour, minute);

describe("delta", () => {
  test("a percent, rounded, up or down", () => {
    expect(delta(43, 29, "7 days", true)).toEqual({
      value: 48,
      text: "48%",
      trend: "up",
      spoken: "48% more than the 7 days before",
    });
    expect(delta(1, 4, "7 days", true).text).toBe("75%");
  });

  test("a difference, or Same", () => {
    expect(delta(6, 5, "28 days")).toMatchObject({ text: "1", trend: "up" });
    expect(delta(2, 4, "7 days").spoken).toBe("2 fewer than the 7 days before");
    expect(delta(6, 6, "7 days")).toMatchObject({
      text: "Same",
      trend: "flat",
    });
    expect(delta(0, 0, "7 days", true).text).toBe("Same");
  });

  test("New when there was nothing before", () => {
    expect(delta(3, 0, "7 days", true)).toMatchObject({
      text: "New",
      trend: "up",
      spoken: "up from none the 7 days before",
    });
  });

  test("Same when the change rounds to nothing", () => {
    expect(delta(1001, 1000, "28 days", true).text).toBe("Same");
  });
});

describe("week", () => {
  test("is the last 7 days, today included, against the 7 before", () => {
    const reads = [
      read(on(10, 8), 5),
      read(on(4, 0, 0), 2),
      // Dec 3 23:59 is the week before; Nov 27 00:00 its first moment
      read(on(3, 23, 59), 3),
      read(new Date(2026, 10, 27), 4),
      // Older than both weeks
      read(new Date(2026, 10, 26, 23, 59), 9),
    ];
    const stats = periodStats(reads, TODAY, "week");
    expect(stats.days).toHaveLength(7);
    expect(stats.days[0].date).toEqual(new Date(2026, 11, 4));
    expect(stats.days[6].date).toEqual(new Date(2026, 11, 10));
    expect(stats.chapters.value).toBe(7);
    expect(stats.chapters.delta.text).toBe("Same");
    expect(stats.daysRead).toMatchObject({ value: 2, of: 7 });
    expect(stats.range).toBe("Dec 4 – Dec 10, 2026");
  });

  test("counts a day by local midnight, not 24 hours back", () => {
    // 08:59 today and 23:00 yesterday are two days, though 10 hours apart
    const stats = periodStats(
      [read(on(10, 8, 59)), read(on(9, 23))],
      TODAY,
      "week",
    );
    expect(stats.daysRead.value).toBe(2);
    expect(stats.days.slice(-2).map((day) => day.chapters)).toEqual([1, 1]);
  });

  test("groups each day with the same weekday before", () => {
    const stats = periodStats(
      [read(on(10), 6), read(on(3), 2), read(on(4), 1)],
      TODAY,
      "week",
    );
    expect(stats.groups).toHaveLength(7);
    expect(stats.groups[6]).toMatchObject({ now: 6, before: 2 });
    expect(stats.groups[0]).toMatchObject({ now: 1, before: 0 });
    expect(stats.groups[6].spoken).toBe(
      "Thursday, Dec 10: 6 chapters, 2 before",
    );
    expect(stats.summary).toBe(
      "Chapters, last 7 days: 7; the 7 days before: 2",
    );
  });

  test("a completion marks its day and counts as finished, not chapters", () => {
    const stats = periodStats(
      [read(on(9), 0), read(on(9), 3), read(on(1), 0), read(on(2), 0)],
      TODAY,
      "week",
    );
    expect(stats.chapters.value).toBe(3);
    expect(stats.finished.value).toBe(1);
    expect(stats.finished.delta).toMatchObject({ value: -1, trend: "down" });
    expect(stats.days[5]).toMatchObject({ read: true, finished: 1 });
  });
});

describe("month", () => {
  test("is the last 28 days against the 28 before", () => {
    const reads = [
      read(new Date(2026, 10, 13), 4), // first day of the month
      read(new Date(2026, 10, 12, 23), 2), // last day before it
      read(new Date(2026, 9, 16), 3), // first day before
      read(new Date(2026, 9, 15, 23), 50), // too old
    ];
    const stats = periodStats(reads, TODAY, "month");
    expect(stats.days).toHaveLength(28);
    expect(stats.days[0].date).toEqual(new Date(2026, 10, 13));
    expect(stats.chapters.value).toBe(4);
    expect(stats.chapters.delta).toMatchObject({ value: -20, text: "20%" });
    expect(stats.range).toBe("Nov 13 – Dec 10, 2026");
  });

  test("groups 7 days at a time, naming the month where it turns", () => {
    const stats = periodStats(
      [read(new Date(2026, 10, 19), 2), read(on(10), 3)],
      TODAY,
      "month",
    );
    expect(stats.groups.map((group) => group.label)).toEqual([
      "Nov 13",
      "20",
      "27",
      "Dec 4",
    ]);
    expect(stats.groups.map((group) => group.now)).toEqual([2, 0, 0, 3]);
    expect(stats.groups[3].name).toBe("Dec 4 – Dec 10");
  });
});

describe("wholeAxis", () => {
  test.each([
    [0, 1, 1],
    [1, 1, 1],
    [2, 2, 2],
    [3, 3, 3],
    [5, 5, 5],
    [6, 6, 3],
    [7, 8, 4],
    [14, 15, 3],
    [26, 30, 3],
    [51, 60, 3],
    [1000, 1000, 5],
    [1234, 1500, 3],
  ])("%i chapters reach %i in %i steps", (max, top, ticks) => {
    expect(wholeAxis(max)).toEqual({ domain: [0, top], ticks });
  });

  test("every step is whole and the tallest bar fits", () => {
    for (let max = 0; max <= 3000; max++) {
      const { domain, ticks } = wholeAxis(max);
      expect(Number.isInteger(domain[1] / ticks)).toBe(true);
      expect(domain[1]).toBeGreaterThanOrEqual(max);
      expect(ticks).toBeLessThanOrEqual(5);
    }
  });

  test("the chart's axis takes the taller of the two periods", () => {
    const reads = [read(on(10), 3), read(on(3), 14)];
    expect(periodStats(reads, TODAY, "week").axis.domain).toEqual([0, 15]);
  });
});

test("a range across new year names both years", () => {
  expect(rangeLabel(new Date(2026, 11, 28), new Date(2027, 0, 3))).toBe(
    "Dec 28, 2026 – Jan 3, 2027",
  );
});

describe("across a daylight-saving change", () => {
  const zone = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = "America/New_York";
  });
  afterAll(() => {
    process.env.TZ = zone;
  });

  test("the 7 days stay on the local calendar", () => {
    // Clocks went back on Sunday, Nov 1 2026: that day had 25 hours
    const today = new Date(2026, 10, 3, 9);
    const stats = periodStats(
      [
        read(new Date(2026, 9, 28, 0, 30), 2),
        read(new Date(2026, 9, 27, 23, 30), 5),
      ],
      today,
      "week",
    );
    expect(stats.days[0].date).toEqual(new Date(2026, 9, 28));
    expect(stats.chapters.value).toBe(2);
    // Oct 27 is the Tuesday before today
    expect(stats.groups[6].before).toBe(5);
  });
});
