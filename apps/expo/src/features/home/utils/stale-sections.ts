import type { SectionId } from "../constants";

const MINUTE = 60_000;

// The viewer's own list and the activity feeds move by the minute; the
// catalog rails by the day.
const SHORT: SectionId[] = ["reading", "planning", "following", "global"];

/** How long a section fetched from AniList stays fresh. */
export const maxAge = (id: SectionId) =>
  SHORT.includes(id) ? 10 * MINUTE : 12 * 60 * MINUTE;

/** Continue reading, New seasons and Read next are worked out on the device. */
export const fromAniList = (id: SectionId) =>
  id !== "continue" && id !== "seasons" && id !== "because";

/** How long a section that failed waits before it is asked for again. */
export const RETRY_AFTER_MS = MINUTE;

type Times = Partial<Record<SectionId, number>>;

/**
 * Each one AniList is asked for, in the order given: missing from the cache,
 * or past its age, unless it failed within the last minute.
 */
export function staleSections(
  ids: SectionId[],
  times: { fetchedAt: Times; failedAt: Times },
  now: number,
  cached: (id: SectionId) => boolean,
): SectionId[] {
  return ids.filter((id) => {
    if (!fromAniList(id)) return false;
    const failed = now - (times.failedAt[id] ?? -Infinity);
    if (failed >= 0 && failed < RETRY_AFTER_MS) return false;
    const age = now - (times.fetchedAt[id] ?? 0);
    // A clock set back makes every age negative: refetch rather than trust it
    return !cached(id) || age < 0 || age > maxAge(id);
  });
}
