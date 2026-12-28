import { useObservable, useValue } from "@legendapp/state/react";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { heldUntil, holdFor, rateLimitWait } from "@/graphql/utils";
import { session$ } from "@/state/session";
import { openExternal } from "@/utils/open-external";
import { useReadingStats } from "../../../hooks/use-reading-stats";
import {
  covers,
  readingStats$,
  refreshGenres,
  refreshReads,
} from "../../../state/reading-stats";
import { type Period, periodStats } from "../../../utils/period";
import {
  anilistStatsUrl,
  daysLabel,
  longestRun,
  streakLabel,
} from "../../../utils/reading-stats";

/** Week's are rolling days, not Home's "this week" from Monday. */
const LEGENDS: Record<Period, { now: string; before: string }> = {
  week: { now: "Last 7 days", before: "7 days before" },
  month: { now: "Last 28 days", before: "28 days before" },
};

/** The Stats screen's data, asked for on focus when it's older than 10 min. */
export function useStats() {
  const userId = useValue(() => session$.user.get()?.id);
  const name = useValue(() => session$.user.get()?.name);
  const reading = useReadingStats();
  const genres = useValue(() =>
    userId == null ? undefined : readingStats$[userId].genres.get(),
  );
  // An observable: only what the period changes reads it (`usePeriod`)
  const period$ = useObservable<Period>("week");
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = useCallback(() => {
    if (userId == null) return;
    clearTimeout(timer.current);
    // AniList asked every request to wait: ask once the wait is over
    const wait = heldUntil() - Date.now();
    if (wait > 0) {
      timer.current = setTimeout(load, wait);
      return;
    }
    setFailed(false);
    Promise.all([refreshReads(userId, true), refreshGenres(userId)]).catch(
      (error) => {
        const wait = rateLimitWait(error);
        if (wait) holdFor(wait);
        setFailed(true);
      },
    );
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => clearTimeout(timer.current);
    }, [load]),
  );

  const all = !!reading && covers(reading.reads, reading.now, true);
  const longest = all ? longestRun(reading.reads.list) : undefined;
  const best =
    reading && longest !== undefined
      ? `Best ${Math.max(longest, reading.streak.count)}`
      : undefined;

  return {
    reading,
    period$,
    streak: reading && {
      count: reading.streak.count,
      /** "Best 11", once the 56 days are in. */
      best,
      spoken: `${streakLabel(reading.streak)}${best ? `, ${best.toLowerCase()}` : ""}. ${daysLabel(reading.days)}`,
    },
    genres: genres?.list,
    /** All-time chapters, each counted once: a genre's share of them. */
    genresTotal: genres?.total,
    failed,
    retry: load,
    openAniList: name ? () => openExternal(anilistStatsUrl(name)) : undefined,
  };
}

export type StatsData = ReturnType<typeof useStats>;

/** The period picked and its figures, for the parts it changes. */
export function usePeriod({ reading, period$ }: StatsData) {
  const period = useValue(period$);
  // Home's 14 days hold a week and the one before; a month waits for 56
  const shown =
    reading && (period === "week" || covers(reading.reads, reading.now, true));
  return {
    period,
    setPeriod: (next: Period) => period$.set(next),
    stats: shown
      ? periodStats(reading.reads.list, reading.now, period)
      : undefined,
    /** The chart's series; "Now" and "Before" where the header is short. */
    legend: LEGENDS[period],
  };
}
