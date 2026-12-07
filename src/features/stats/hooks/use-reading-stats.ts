import { useValue } from "@legendapp/state/react";
import { session$ } from "@/state/session";
import { covers, readingStats$ } from "../state/reading-stats";
import { today$ } from "../state/today";
import {
  dailyChapters,
  lastDays,
  streak,
  weeklyChapters,
} from "../utils/reading-stats";

/** The viewer's streak, last 14 days and weeks; undefined until fetched. */
export function useReadingStats() {
  const userId = useValue(() => session$.user.get()?.id);
  const reads = useValue(() =>
    userId == null ? undefined : readingStats$[userId].reads.get(),
  );
  const today = useValue(today$);
  if (!reads) return undefined;
  const now = new Date(today);
  const weeks = weeklyChapters(reads.list, now);
  return {
    streak: streak(reads.list, now, reads.from),
    days: lastDays(reads.list, now),
    weeks,
    thisWeek: weeks[weeks.length - 1].chapters,
    /** Every day of the 8 weeks, for Stats' calendar. */
    calendar: dailyChapters(reads.list, now),
    /** Whether `weeks` holds all 8 weeks, not only Home's 14 days. */
    allWeeks: covers(reads, now, true),
  };
}

export type ReadingStats = NonNullable<ReturnType<typeof useReadingStats>>;
