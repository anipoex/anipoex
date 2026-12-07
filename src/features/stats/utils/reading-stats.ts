/** A read on AniList: when (Unix seconds), chapters, the activity's id. */
export type Read = [createdAt: number, chapters: number, id: number];

/** A list activity with progress (a read or reread) or a completion. */
export const isRead = (activity: {
  status: string | null;
  progress: string | null;
}) => !!activity.progress || activity.status === "completed";

export const DAY_COUNT = 14;
export const WEEK_COUNT = 8;

/**
 * Chapters in an activity's progress: "40 - 46" is 7, "46" is 1. "completed"
 * has none, and AniList merges runs, so it's approximate.
 */
export function chaptersOf(progress: string | null | undefined): number {
  const range = progress?.match(/(\d+)\s*-\s*(\d+)/);
  if (range) return Math.max(1, Number(range[2]) - Number(range[1]) + 1);
  return progress && /\d/.test(progress) ? 1 : 0;
}

/** The device's local day, as a key: time zone changes move reads with it. */
export const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

const atSeconds = (seconds: number) => new Date(seconds * 1000);

/** Local midnight `days` after `date` (before, when negative). */
export function addDays(date: Date, days: number) {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + days);
  return day;
}

/** Monday of the week `date` falls in, at local midnight. */
export const weekStart = (date: Date) =>
  addDays(date, -((date.getDay() + 6) % 7));

/** The earliest moment the Home card or the Stats screen reads. */
export const windowStart = (now: Date, weeks: boolean) =>
  weeks
    ? addDays(weekStart(now), -7 * (WEEK_COUNT - 1))
    : addDays(now, 1 - DAY_COUNT);

export const readDays = (reads: Read[]) =>
  new Set(reads.map(([at]) => dayKey(atSeconds(at))));

/**
 * Days in a row with a read, back from today; today may still be empty.
 * `end` is the day without a read before it (Unix seconds); `final` is false
 * while that day is older than `from`, the oldest moment fetched.
 */
export function streak(reads: Read[], now: Date, from: number) {
  const days = readDays(reads);
  let day = days.has(dayKey(now)) ? addDays(now, 0) : addDays(now, -1);
  let count = 0;
  while (days.has(dayKey(day))) {
    count++;
    day = addDays(day, -1);
  }
  const end = day.getTime() / 1000;
  return { count, end, final: end >= from };
}

/** Whether each of the last `count` days has a read, oldest first. */
export function lastDays(reads: Read[], now: Date, count = DAY_COUNT) {
  const days = readDays(reads);
  return Array.from({ length: count }, (_, i) =>
    days.has(dayKey(addDays(now, i + 1 - count))),
  );
}

/** Chapters read in each of the last `count` weeks (Monday first), oldest first. */
export function weeklyChapters(reads: Read[], now: Date, count = WEEK_COUNT) {
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: count }, (_, i) => ({
    start: addDays(thisWeek, -7 * (count - 1 - i)),
    chapters: 0,
  }));
  for (const [at, chapters] of reads) {
    const start = weekStart(atSeconds(at)).getTime();
    const week = weeks.find((w) => w.start.getTime() === start);
    if (week) week.chapters += chapters;
  }
  return weeks;
}

/**
 * Each day of the last 8 weeks up to today, Monday first, with its
 * chapters: a day with only a completion counts 1, so it still shows.
 */
export function dailyChapters(reads: Read[], now: Date) {
  const chapters = new Map<string, number>();
  for (const [at, n] of reads) {
    const key = dayKey(atSeconds(at));
    chapters.set(key, (chapters.get(key) ?? 0) + Math.max(1, n));
  }
  const days: { date: Date; count: number }[] = [];
  const today = dayKey(now);
  for (let day = windowStart(now, true); ; day = addDays(day, 1)) {
    days.push({ date: day, count: chapters.get(dayKey(day)) ?? 0 });
    if (dayKey(day) === today) return days;
  }
}

/** What the calendar says to a screen reader, in place of its cells. */
export function calendarLabel(days: { count: number }[]) {
  let run = 0;
  let longest = 0;
  for (const { count } of days) {
    run = count ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const read = days.filter((day) => day.count).length;
  return `Read on ${read} of the last ${days.length} days, longest run ${longest} ${longest === 1 ? "day" : "days"}`;
}

export const streakLabel = ({
  count,
  final,
}: {
  count: number;
  final: boolean;
}) => `${count}${final ? "" : "+"} ${count === 1 && final ? "day" : "days"}`;

export const chaptersLabel = (count: number) =>
  `${count.toLocaleString()} ${count === 1 ? "chapter" : "chapters"}`;

/** "Nov 17", in the device's language. */
export const shortDate = (date: Date) =>
  date.toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** "Week of Nov 9", or "This week" for the current one. */
export const weekName = (start: Date, current: boolean) =>
  current ? "This week" : `Week of ${shortDate(start)}`;

/** What a screen reader hears before the weeks: their total and the best. */
export function weeksSummary(weeks: { start: Date; chapters: number }[]) {
  const total = weeks.reduce((sum, week) => sum + week.chapters, 0);
  const best = weeks.reduce((a, b) => (b.chapters > a.chapters ? b : a));
  const most = best.chapters
    ? `; most: ${weekName(best.start, best === weeks.at(-1))}, ${chaptersLabel(best.chapters)}`
    : "";
  return `Chapters per week: ${chaptersLabel(total)} in the last ${weeks.length} weeks${most}`;
}

/** What the 14-day strip says to a screen reader. */
export const daysLabel = (days: boolean[]) =>
  `Read on ${days.filter(Boolean).length} of the last ${days.length} days`;

/** Each week's axis label: "Oct 12", then the day until the month turns. */
export const weekLabels = (starts: Date[]) =>
  starts.map((start, i) =>
    i === starts.length - 1
      ? "This week"
      : i === 0 || start.getMonth() !== starts[i - 1].getMonth()
        ? shortDate(start)
        : String(start.getDate()),
  );

export const anilistStatsUrl = (name: string) =>
  `https://anilist.co/user/${encodeURIComponent(name)}/stats/manga/overview`;
