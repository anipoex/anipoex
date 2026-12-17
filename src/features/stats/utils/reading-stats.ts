import { anilist } from "@/features/trackers/definitions";
import { timeAgo } from "@/utils/time-ago";

/** A read on AniList: when (Unix seconds), chapters, the activity's id. */
export type Read = [createdAt: number, chapters: number, id: number];

/**
 * A list activity with a chapter in its progress (a read or reread) or a
 * completion, so a read without chapters is always a completion.
 */
export const isRead = (activity: {
  status: string | null;
  progress: string | null;
}) => /\d/.test(activity.progress ?? "") || activity.status === "completed";

export const DAY_COUNT = 14;
/** Stats' Month and the 28 days before it. */
export const STATS_DAYS = 56;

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

export const atSeconds = (seconds: number) => new Date(seconds * 1000);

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

/** The earliest moment the Home card or the Stats screen (`stats`) reads. */
export const windowStart = (now: Date, stats: boolean) =>
  addDays(now, 1 - (stats ? STATS_DAYS : DAY_COUNT));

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

/** Chapters read since `start`, as Home's "this week". */
export const chaptersSince = (reads: Read[], start: Date) =>
  reads.reduce(
    (sum, [at, chapters]) =>
      at >= start.getTime() / 1000 ? sum + chapters : sum,
    0,
  );

/** The most days in a row with a read, among the reads given. */
export function longestRun(reads: Read[]) {
  const days = readDays(reads);
  if (!reads.length) return 0;
  const oldest = Math.min(...reads.map(([at]) => at));
  let run = 0;
  let longest = 0;
  for (let day = addDays(atSeconds(oldest), 0); days.size; ) {
    const read = days.delete(dayKey(day));
    run = read ? run + 1 : 0;
    longest = Math.max(longest, run);
    day = addDays(day, 1);
  }
  return longest;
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

/** What the 14-day strip says to a screen reader. */
export const daysLabel = (days: boolean[]) =>
  `Read on ${days.filter(Boolean).length} of the last ${days.length} days`;

/** "5h ago" within a day, then "Yesterday", then "Dec 9", shown and spoken. */
export function updatedLabel(seconds: number, now = Date.now()) {
  if (now / 1000 - seconds < 86_400) return timeAgo(seconds, now);
  const date = atSeconds(seconds);
  const label =
    dayKey(date) === dayKey(addDays(new Date(now), -1))
      ? "Yesterday"
      : shortDate(date);
  return { short: label, spoken: label };
}

export const anilistStatsUrl = (name: string) =>
  `${anilist.site}/user/${encodeURIComponent(name)}/stats/manga/overview`;
