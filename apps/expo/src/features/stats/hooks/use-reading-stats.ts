import { useValue } from "@legendapp/state/react";
import { session$ } from "@/state/session";
import { readingStats$ } from "../state/reading-stats";
import { today$ } from "../state/today";
import {
  chaptersSince,
  lastDays,
  streak,
  weekStart,
} from "../utils/reading-stats";

/** The viewer's streak, last 14 days and this week; undefined until fetched. */
export function useReadingStats() {
  const userId = useValue(() => session$.user.get()?.id);
  const reads = useValue(() =>
    userId == null ? undefined : readingStats$[userId].reads.get(),
  );
  const today = useValue(today$);
  if (!reads) return undefined;
  const now = new Date(today);
  return {
    streak: streak(reads.list, now, reads.from),
    days: lastDays(reads.list, now),
    thisWeek: chaptersSince(reads.list, weekStart(now)),
    reads,
    now,
  };
}

export type ReadingStats = NonNullable<ReturnType<typeof useReadingStats>>;
