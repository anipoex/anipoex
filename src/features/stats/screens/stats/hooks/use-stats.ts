import { useValue } from "@legendapp/state/react";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { heldUntil, holdFor, rateLimitWait } from "@/graphql/utils";
import { session$ } from "@/state/session";
import { openExternal } from "@/utils/open-external";
import { useReadingStats } from "../../../hooks/use-reading-stats";
import {
  readingStats$,
  refreshGenres,
  refreshReads,
} from "../../../state/reading-stats";
import {
  anilistStatsUrl,
  calendarLabel,
  chaptersLabel,
  weekLabels,
  weekName,
  weeksSummary,
} from "../../../utils/reading-stats";

/** The Stats screen's data, asked for on focus when it's older than 10 min. */
export function useStats() {
  const userId = useValue(() => session$.user.get()?.id);
  const name = useValue(() => session$.user.get()?.name);
  const reading = useReadingStats();
  const genres = useValue(() =>
    userId == null ? undefined : readingStats$[userId].genres.list.get(),
  );
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const labels = reading && weekLabels(reading.weeks.map((week) => week.start));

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

  return {
    reading,
    /** Home's 14 days don't fill the chart: it waits for the 8 weeks. */
    weeks: reading?.allWeeks
      ? reading.weeks.map((week, i, all) => {
          const name = weekName(week.start, i === all.length - 1);
          return {
            ...week,
            label: labels?.[i] ?? "",
            current: i === all.length - 1,
            /** "Week of Nov 9", or "This week" */
            name,
            /** "Week of Nov 9: 39 chapters" */
            spoken: `${name}: ${chaptersLabel(week.chapters)}`,
          };
        })
      : undefined,
    weeksSummary: reading?.allWeeks ? weeksSummary(reading.weeks) : undefined,
    /** The 8 weeks' days for the streak's calendar, once they're all in. */
    calendar: reading?.allWeeks
      ? { days: reading.calendar, label: calendarLabel(reading.calendar) }
      : undefined,
    genres,
    failed,
    retry: load,
    openAniList: name ? () => openExternal(anilistStatsUrl(name)) : undefined,
  };
}

export type StatsData = ReturnType<typeof useStats>;
