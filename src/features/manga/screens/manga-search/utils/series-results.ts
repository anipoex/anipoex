import { toLocalManga } from "@/features/local-catalog/utils/to-manga";
import { mangaKey, type SourceKey } from "@/features/manga/utils/manga-key";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import type { Series, TrackerId } from "@/features/trackers/tracker";
import { seriesEntry } from "@/features/trackers/utils/to-entry";

/**
 * A site's results as grid entries, each once, as pages can repeat a
 * series. One already in your lists shows as that entry, with its progress.
 */
export function seriesResults(
  source: TrackerId,
  series: Series[],
  tracked: (key: SourceKey) => MangaEntry | undefined,
  seen = new Set<string>(),
): MangaEntry[] {
  return series.flatMap((s) => {
    const key = mangaKey(source, s.id);
    const held = tracked(key);
    // A held one shows under its holder's key (a local manga's).
    const shown = held?.key ?? key;
    if (seen.has(shown)) return [];
    seen.add(shown);
    return held ?? toLocalManga(seriesEntry(s), undefined, key).media;
  });
}
