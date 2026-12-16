import { useAllInstalledSources } from "@/features/extensions";
import { cachedProgress } from "../state/cached-progress";
import { manualTitles } from "../state/manual-matches";
import { autoPick, recordProbe } from "../state/probes";
import { prequelTitles } from "../state/season-offsets";
import { resumeSource, selectSource, source$ } from "../state/source";
import { mangaKey } from "../utils/manga-key";
import { searchTitles } from "../utils/source-match";
import type { MangaDetail } from "../utils/to-detail";

/**
 * `select` stores a new pick, `resume` finishes one that has no manga yet,
 * `pick` takes the best source by its stored probes when nothing is chosen.
 */
export function useSourceSearch(
  manga: Pick<MangaDetail, "id" | "title" | "synonyms"> | undefined,
) {
  const sources = useAllInstalledSources();

  const run =
    (action: typeof selectSource | typeof resumeSource) =>
    async (sourceId: string) => {
      const source = sources.find((entry) => entry.id === sourceId);
      if (!manga || !source) return;
      const key = mangaKey("anilist", manga.id);
      const found = await action(
        key,
        source,
        searchTitles(manga, manualTitles(key), prequelTitles(key)),
      );
      // No match or a failure loads no chapters: its probe is recorded here.
      if (found === null) recordProbe(key, source, "no-match");
      else if (found && "error" in found) recordProbe(key, source, found);
    };

  // Another device's scan picks stay there, but its probes come along.
  const pick = () => {
    if (!manga) return;
    const key = mangaKey("anilist", manga.id);
    if (source$[key].peek() !== undefined) return;
    autoPick(
      key,
      sources,
      searchTitles(manga, manualTitles(key), prequelTitles(key)),
      cachedProgress(manga.id) ?? 0,
    );
  };

  return { select: run(selectSource), resume: run(resumeSource), pick };
}
