import {
  type LocalManga,
  toLocalManga,
} from "@/features/local-catalog/utils/to-manga";
import { mangaKey } from "@/features/manga/utils/manga-key";
import type { CachedSeries } from "../state/series";
import type { TrackerId } from "../tracker";
import { seriesEntry } from "./to-entry";

/** How long a cached series stands before opening it reads it again. */
export const SERIES_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const isStale = (cached: CachedSeries | undefined, now: number) =>
  !cached || now - cached.fetchedAt > SERIES_TTL_MS;

const made = new WeakMap<CachedSeries, LocalManga>();

/**
 * A series not in your lists, as the detail reads a local manga: the same
 * object while its cached copy is unchanged.
 */
export function seriesManga(
  tracker: TrackerId,
  cached: CachedSeries,
): LocalManga {
  let manga = made.get(cached);
  if (!manga) {
    const key = mangaKey(tracker, cached.id);
    manga = toLocalManga(seriesEntry(cached), undefined, key);
    made.set(cached, manga);
  }
  return manga;
}
