import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { client } from "@/graphql/client";
import { ObservablePersist } from "@/state/observable-persist";
import {
  ReadingActivityDocument,
  ReadingGenresDocument,
} from "../graphql/reading-stats.generated";
import {
  chaptersOf,
  isRead,
  type Read,
  streak,
  windowStart,
} from "../utils/reading-stats";

export interface Genre {
  genre: string;
  chapters: number;
}

interface Reads {
  /** When activities newer than `to` were last asked for (ms). */
  at: number;
  /** Unix seconds: every read after this is in `list`. */
  from: number;
  /** The newest activity seen (Unix seconds): the next refresh starts there. */
  to: number;
  /** Newest first. */
  list: Read[];
}

interface UserStats {
  reads?: Reads;
  /**
   * `total`: all-time chapters read, each counted once, for each genre's share;
   * null when AniList had no statistics.
   */
  genres?: { at: number; list: Genre[]; total?: number | null };
}

const MAX_AGE = 10 * 60_000;
// AniList's all-time genres barely move, as the catalog rails
const GENRES_MAX_AGE = 12 * 60 * 60_000;
// shortcut: a longer streak shows as "N+ days" until later refreshes reach it.
const MAX_PAGES = 10;
const LOOKBACK = 365 * 86_400;
/** AniList merges a quick next read into the last activity: ask again for it. */
const OVERLAP = 86_400;
const NEWEST = 2 ** 31 - 1;

/** By AniList user id; this device only, not synced. */
export const readingStats$ = observable<Record<number, UserStats>>({});
syncObservable(readingStats$, {
  persist: {
    name: "reading-stats",
    plugin: ObservablePersist,
    transform: { load: dropUnkeyed },
  },
});

/** Reads saved before they had ids share one key in a merge: fetch them again. */
export function dropUnkeyed(saved: Record<number, UserStats> | undefined) {
  for (const user of Object.values(saved ?? {}))
    if (user.reads && user.reads.to === undefined) delete user.reads;
  return saved ?? {};
}

const running = new Map<string, Promise<void>>();

/** One run per key at a time: Home and Stats asking together share it. */
function once(key: string, run: () => Promise<void>) {
  const current = running.get(key);
  if (current) return current;
  const next = run().finally(() => running.delete(key));
  running.set(key, next);
  return next;
}

const fresh = (at: number | undefined, maxAge = MAX_AGE) =>
  at !== undefined && Date.now() - at < maxAge && Date.now() >= at;

/** Whether the reads reach back to the Stats screen's 56 days, or Home's 14. */
export const covers = (reads: Reads, now: Date, stats: boolean) =>
  reads.from <= windowStart(now, stats).getTime() / 1000;

export const hasReads = (userId: number) =>
  !!readingStats$[userId].reads.peek();

/** One page of list activities between `since` and `until`, newest first. */
async function activityPage(userId: number, since: number, until: number) {
  const { data } = await client.query({
    query: ReadingActivityDocument,
    variables: { userId, since, until },
    fetchPolicy: "no-cache",
    context: { silent: true },
  });
  return {
    activities: (data?.Page?.activities ?? []).flatMap((a) =>
      a?.__typename === "ListActivity" ? [a] : [],
    ),
    more: !!data?.Page?.pageInfo?.hasNextPage,
  };
}

/**
 * Asks only for activities newer than the saved ones, then back in time until
 * the window is in and the streak has ended. Throws as AniList does, 429s too.
 */
async function fetchReads(userId: number, stats: boolean) {
  const now = new Date();
  const start = windowStart(now, stats).getTime() / 1000;
  const floor = Math.floor(start - LOOKBACK);
  const saved = readingStats$[userId].reads.peek();
  const reads = new Map<number, Read>();
  const keep = (list: Read[]) => {
    for (const read of list) if (!reads.has(read[2])) reads.set(read[2], read);
  };
  const list = () => [...reads.values()].sort((a, b) => b[0] - a[0]);
  const upToDate = !!saved && fresh(saved.at);
  const at = upToDate ? saved.at : Date.now();
  let to = saved?.to ?? 0;
  let from = NEWEST;
  // Down to the saved activities first, then on to the floor; after a break
  // longer than the window, paging the gap costs more than a cold fetch
  let since =
    saved && !upToDate && to - OVERLAP >= start ? to - OVERLAP : floor;
  if (saved && upToDate) {
    keep(saved.list);
    from = saved.from;
  }
  // Pages overlap by a second: activities sharing one can span two pages
  let edge = 1;
  for (let extra = 0; from > floor && extra < MAX_PAGES; ) {
    if (from <= start) {
      if (streak(list(), now, from).final) break;
      extra++;
    }
    const last = from;
    const until = Math.min(NEWEST, from + edge);
    const { activities, more } = await activityPage(userId, since, until);
    for (const activity of activities) {
      if (isRead(activity))
        reads.set(activity.id, [
          activity.createdAt,
          chaptersOf(activity.progress),
          activity.id,
        ]);
      to = Math.max(to, activity.createdAt);
      from = activity.createdAt;
    }
    // A full page within one second would come back forever: step past it
    edge = from === last ? 0 : 1;
    if (more && activities.length) continue;
    from = since;
    if (saved && since > floor) {
      keep(saved.list);
      from = saved.from;
      since = floor;
    }
  }
  // What's left is the 56 days and the streak: older reads change neither
  const sorted = list();
  const cut = Math.max(
    from,
    Math.min(
      windowStart(now, true).getTime() / 1000,
      streak(sorted, now, from).end,
    ),
  );
  readingStats$[userId].reads.set({
    at,
    from: cut,
    to,
    list: sorted.filter(([createdAt]) => createdAt >= cut),
  });
}

/** Home's 14 days, or the Stats screen's 56 (`stats`), at most every 10 min. */
export function refreshReads(userId: number, stats: boolean): Promise<void> {
  const reads = readingStats$[userId].reads.peek();
  if (reads && fresh(reads.at) && covers(reads, new Date(), stats))
    return Promise.resolve();
  const current = running.get(`reads:${userId}`);
  // Stats' 56 days after Home's 14 ask only for the days still missing
  if (current) return current.then(() => refreshReads(userId, stats));
  return once(`reads:${userId}`, () => fetchReads(userId, stats));
}

/** All-time genres by chapters read: the Stats screen only, every 12 hours. */
export function refreshGenres(userId: number) {
  const saved = readingStats$[userId].genres.peek();
  // Genres saved before the total came with them are asked for again once
  if (saved?.total !== undefined && fresh(saved.at, GENRES_MAX_AGE))
    return Promise.resolve();
  return once(`genres:${userId}`, async () => {
    const { data } = await client.query({
      query: ReadingGenresDocument,
      variables: { userId },
      fetchPolicy: "no-cache",
      context: { silent: true },
    });
    const manga = data?.User?.statistics?.manga;
    const list = (manga?.genres ?? [])
      .flatMap((g) =>
        g?.genre ? [{ genre: g.genre, chapters: g.chaptersRead }] : [],
      )
      .sort((a, b) => b.chapters - a.chapters);
    readingStats$[userId].genres.set({
      at: Date.now(),
      list,
      // null, not undefined: an answer without statistics still waits 12 hours
      total: manga?.chaptersRead ?? null,
    });
  });
}
