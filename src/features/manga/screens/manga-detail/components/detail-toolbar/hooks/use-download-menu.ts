import { useValue } from "@legendapp/state/react";
import { toast } from "@/components/ui/toast";
import { downloaded$, inQueue } from "@/features/downloads";
import { downloadMenu } from "@/features/downloads/utils/download-menu";
import { isRuntimeAvailable } from "@/features/extensions";
import { useEntryProgress } from "@/features/manga/hooks/use-entry-progress";
import type { SourceMatch } from "@/features/manga/utils/source-match";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import type { MangaDetail } from "@/features/manga/utils/to-detail";

/**
 * Reads the downloaded hashes as one string, so a running download's progress
 * tick never re-renders the screen. Undefined until matched or with no runtime.
 */
export function useDownloadMenu(
  manga: MangaDetail,
  chapters: Chapter[],
  match: SourceMatch | undefined,
  sourceName: string,
) {
  const progress = useEntryProgress(manga);
  const key = manga.key;
  const hashes = useValue(() =>
    match
      ? Object.keys(downloaded$[`${key}/${match.sourceId}`].get() ?? {})
          .sort()
          .join(",")
      : "",
  );
  const queued = useValue(() => (match ? inQueue(key, match.sourceId) : false));

  if (!match?.manga || !isRuntimeAvailable) return undefined;

  return downloadMenu({
    manga: {
      id: manga.id,
      key: manga.local ? key : undefined,
      title: manga.title?.userPreferred ?? "",
      cover:
        manga.coverImage?.extraLarge ?? manga.coverImage?.large ?? undefined,
    },
    source: { id: match.sourceId, name: sourceName },
    chapters,
    progress,
    downloadedHashes: new Set(hashes ? hashes.split(",") : []),
    queued,
    notify: toast,
  });
}
