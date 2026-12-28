import {
  addDays,
  atSeconds,
  chaptersLabel,
  dayKey,
  type Read,
  shortDate,
} from "./reading-stats";

export type Period = "week" | "month";

export const PERIOD_DAYS: Record<Period, number> = { week: 7, month: 28 };

export interface Day {
  date: Date;
  chapters: number;
  /** Completions: reads without chapters. */
  finished: number;
  read: boolean;
}

type Tally = Pick<Day, "chapters" | "finished">;

export type Trend = "up" | "down" | "flat";

export interface Delta {
  /** The signed change, a percent or a count. */
  value: number;
  /** "48%", "2", "Same" or "New"; the trend gives its arrow. */
  text: string;
  trend: Trend;
  /** "48% more than the 7 days before". */
  spoken: string;
}

/** Each day of the `count` days that end `end` days before today, oldest first. */
function daysOf(byDay: Map<string, Tally>, now: Date, count: number, end = 0) {
  return Array.from({ length: count }, (_, i): Day => {
    const date = addDays(now, i + 1 - count - end);
    const day = byDay.get(dayKey(date));
    return { date, chapters: 0, finished: 0, ...day, read: !!day };
  });
}

const sum = (days: Day[], key: "chapters" | "finished") =>
  days.reduce((total, day) => total + day[key], 0);

/**
 * `now` against `before`: a percent for `percent`, else the difference. More
 * is up, as every figure here counts reading.
 */
export function delta(
  now: number,
  before: number,
  span: string,
  percent = false,
): Delta {
  const than = `the ${span} before`;
  if (percent && !before && now)
    return {
      value: 1,
      text: "New",
      trend: "up",
      spoken: `up from none ${than}`,
    };
  const diff = percent
    ? Math.round(((now - before) / (before || 1)) * 100)
    : now - before;
  if (!diff)
    return { value: 0, text: "Same", trend: "flat", spoken: `same as ${than}` };
  const unit = percent ? "%" : "";
  return {
    value: diff,
    text: `${Math.abs(diff)}${unit}`,
    trend: diff > 0 ? "up" : "down",
    spoken: `${Math.abs(diff)}${unit} ${diff > 0 ? "more" : "fewer"} than ${than}`,
  };
}

/** "Dec 4 – Dec 10, 2026", with each year when they differ. */
export function rangeLabel(start: Date, end: Date) {
  if (start.getFullYear() === end.getFullYear())
    return `${shortDate(start)} – ${shortDate(end)}, ${end.getFullYear()}`;
  const long = (date: Date) =>
    date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  return `${long(start)} – ${long(end)}`;
}

const weekday = (date: Date, weekday: "narrow" | "long") =>
  date.toLocaleDateString(undefined, { weekday });

/**
 * The chart's groups: each day of a week, or each 7 days of a month, with
 * the same stretch of the period before.
 */
function groupsOf(now: Day[], before: Day[], period: Period) {
  if (period === "week")
    return now.map((day, i) => ({
      label: weekday(day.date, "narrow"),
      short: weekday(day.date, "narrow"),
      name: `${weekday(day.date, "long")}, ${shortDate(day.date)}`,
      now: day.chapters,
      before: before[i].chapters,
    }));
  return [0, 7, 14, 21].map((first, i) => {
    const start = now[first].date;
    const turns =
      i === 0 || start.getMonth() !== now[first - 7].date.getMonth();
    return {
      label: turns ? shortDate(start) : String(start.getDate()),
      /** The day alone, where large text leaves no room for the month. */
      short: String(start.getDate()),
      name: `${shortDate(start)} – ${shortDate(now[first + 6].date)}`,
      now: sum(now.slice(first, first + 7), "chapters"),
      before: sum(before.slice(first, first + 7), "chapters"),
    };
  });
}

/**
 * A whole-number value axis from 0 to at least `max`. Steps are 1, 2 or 5
 * (×10ⁿ), the ones the web chart's scale keeps as they are.
 */
export function wholeAxis(max: number) {
  const least = Math.max(max / 5, 1);
  const power = 10 ** Math.floor(Math.log10(least));
  const step = ([1, 2, 5].find((n) => n * power >= least) ?? 10) * power;
  const ticks = Math.max(Math.ceil(max / step), 1);
  return { domain: [0, ticks * step] as [number, number], ticks };
}

/**
 * The period that ends today against the one before it, by local day: the
 * last 7 days against the 7 before, or 28 against 28.
 */
export function periodStats(reads: Read[], today: Date, period: Period) {
  const count = PERIOD_DAYS[period];
  const span = `${count} days`;
  const byDay = new Map<string, Tally>();
  for (const [at, chapters] of reads) {
    const key = dayKey(atSeconds(at));
    const day = byDay.get(key) ?? { chapters: 0, finished: 0 };
    day.chapters += chapters;
    if (!chapters) day.finished++;
    byDay.set(key, day);
  }
  const now = daysOf(byDay, today, count);
  const before = daysOf(byDay, today, count, count);
  const chapters = [sum(now, "chapters"), sum(before, "chapters")] as const;
  const read = [now, before].map((d) => d.filter((day) => day.read).length);
  const finished = [sum(now, "finished"), sum(before, "finished")] as const;
  const groups = groupsOf(now, before, period).map((group) => ({
    ...group,
    spoken: `${group.name}: ${chaptersLabel(group.now)}, ${group.before.toLocaleString()} before`,
  }));

  return {
    days: now,
    range: rangeLabel(now[0].date, today),
    chapters: {
      value: chapters[0],
      delta: delta(chapters[0], chapters[1], span, true),
    },
    daysRead: {
      value: read[0],
      of: count,
      delta: delta(read[0], read[1], span),
    },
    finished: {
      value: finished[0],
      delta: delta(finished[0], finished[1], span),
    },
    groups,
    axis: wholeAxis(Math.max(...groups.flatMap((g) => [g.now, g.before]))),
    /** What a screen reader hears for the chart, before its groups. */
    summary: `Chapters, last ${span}: ${chapters[0].toLocaleString()}; the ${span} before: ${chapters[1].toLocaleString()}`,
  };
}

export type PeriodStats = ReturnType<typeof periodStats>;
