import { useValue } from "@legendapp/state/react";
import { toast } from "@/components/ui/toast";
import {
  cancelAllDownloads,
  cancelDownload,
  cancelGroupDownloads,
  chapterHash,
  deleteDownloads,
  downloaded$,
  downloadKey,
  downloadOne,
  downloadStateOf,
  pauseDownload,
  type QueuedDownload,
  queuedMangaKey,
  resumeDownload,
  retryDownload,
} from "@/features/downloads";
import { dropPosition } from "@/features/manga/state/reading-positions";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import { type DownloadActions, downloadItems } from "../utils/download-items";

/**
 * The chapter's download state, which re-renders the row only when it
 * changes, and what each state's actions do.
 */
export function useChapterDownload(
  manga: QueuedDownload["manga"],
  source: QueuedDownload["source"] | undefined,
  chapter: Chapter,
  /** The saved page the row shows, which the menu can clear. */
  page: string | undefined,
) {
  const keyOfManga = queuedMangaKey({ manga });
  const state = useValue(() =>
    source ? downloadStateOf(keyOfManga, source.id, chapter.id) : "none",
  );
  const hash = chapterHash(chapter.id);
  const key = source ? downloadKey(keyOfManga, source.id, hash) : "";
  const actions: DownloadActions = {
    download: () => {
      if (source) downloadOne(manga, source, chapter);
    },
    cancel: () => cancelDownload(key),
    cancelGroup: () => {
      if (source) cancelGroupDownloads(keyOfManga, source.id);
    },
    cancelAll: cancelAllDownloads,
    retry: () => retryDownload(key),
    pause: () => pauseDownload(key),
    resume: () => resumeDownload(key),
    remove: () => {
      if (!source) return;
      deleteDownloads(keyOfManga, source.id, [hash]).catch(() =>
        toast.error("Couldn't delete the download"),
      );
    },
    removeAll: () => {
      if (!source) return;
      const files = downloaded$[`${keyOfManga}/${source.id}`].peek() ?? {};
      deleteDownloads(keyOfManga, source.id, Object.keys(files)).catch(() =>
        toast.error("Couldn't delete the downloads"),
      );
    },
    clearPage: page ? () => dropPosition(keyOfManga, chapter.id) : undefined,
  };
  /** What the row's button does; queued, running, local and cloud open its menu instead. */
  const press = {
    none: actions.download,
    queued: undefined,
    running: undefined,
    paused: actions.resume,
    failed: actions.retry,
    local: undefined,
    cloud: undefined,
  }[state];

  return {
    state,
    key,
    actions,
    press,
    items: source ? downloadItems(state, actions) : [],
  };
}
