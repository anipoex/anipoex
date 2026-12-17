import { toLocalManga } from "@/features/local-catalog/utils/to-manga";
import { mangaKey, type SourceKey } from "@/features/manga/utils/manga-key";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import type { Series } from "@/features/trackers/mangaupdates/mangaupdates";
import { seriesEntry } from "@/features/trackers/mangaupdates/utils/to-entry";

/**
 * MangaUpdates results as grid entries, each once, as pages can repeat a
 * series. One already tracked shows as its list entry, with its progress.
 */
export function seriesResults(
  series: Series[],
  tracked: (key: SourceKey) => MangaEntry | undefined,
  seen = new Set<string>(),
): MangaEntry[] {
  return series.flatMap((s) => {
    const key = mangaKey("mangaupdates", s.id);
    if (seen.has(key)) return [];
    seen.add(key);
    return tracked(key) ?? toLocalManga(seriesEntry(s), undefined, key).media;
  });
}
