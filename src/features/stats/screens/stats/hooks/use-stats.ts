import { useValue } from "@legendapp/state/react";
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
  longestRun,
  streakLabel,
} from "../../../utils/reading-stats";

/** The Stats screen's data, asked for on focus when it's older than 10 min. */
export function useStats() {
  const userId = useValue(() => session$.user.get()?.id);
  const name = useValue(() => session$.user.get()?.name);
  const reading = useReadingStats();
  const genres = useValue(() =>
    userId == null ? undefined : readingStats$[userId].genres.get(),
  );
  const [period, setPeriod] = useState<Period>("week");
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

  // Home's 14 days hold a week and the one before; a month waits for 56
  const all = !!reading && covers(reading.reads, reading.now, true);
  const shown = reading && (period === "week" || all);
  const best = all ? longestRun(reading.reads.list) : undefined;

  return {
    reading,
    period,
    setPeriod,
    stats: shown
      ? periodStats(reading.reads.list, reading.now, period)
      : undefined,
    streak: reading && {
      label: streakLabel(reading.streak),
      count: reading.streak.count,
      /** "Best 11", once the 56 days are in. */
      best:
        best === undefined
          ? undefined
          : `Best ${Math.max(best, reading.streak.count)}`,
    },
    /** "This week" in the legend, "Now" where the header is short of room. */
    legend: {
      now: period === "week" ? "This week" : "This month",
      before: "Previous",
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
