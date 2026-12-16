import type { MangaKey } from "@/features/manga/utils/manga-key";
import {
  downloaded$,
  downloadQueue$,
  queuedMangaKey,
} from "../state/download-queue";
import { chapterHash, downloadKey } from "./paths";

export type DownloadState =
  | "none"
  | "queued"
  | "running"
  | "paused"
  | "failed"
  | "local"
  | "cloud";

/** Tracked with `get()`, so `useValue(() => downloadStateOf(…))` re-renders only when it changes. */
export function downloadStateOf(
  manga: MangaKey,
  sourceId: string,
  url: string,
): DownloadState {
  const hash = chapterHash(url);
  return (
    downloadQueue$[downloadKey(manga, sourceId, hash)].state.get() ??
    downloaded$[`${manga}/${sourceId}`][hash].get() ??
    "none"
  );
}

/** Chapters downloaded from one source, tracked like `downloadStateOf`. */
export const sourceDownloads = (manga: MangaKey, sourceId: string) =>
  Object.keys(downloaded$[`${manga}/${sourceId}`].get() ?? {}).length;

/** Chapters downloaded from all of a manga's sources. */
export function mangaDownloads(manga: MangaKey) {
  const prefix = `${manga}/`;
  let count = 0;
  for (const [key, files] of Object.entries(downloaded$.get()))
    if (key.startsWith(prefix)) count += Object.keys(files).length;
  return count;
}

/** Whether a chapter of this manga from this source is in the queue, tracked like `downloadStateOf`. */
export const inQueue = (manga: MangaKey, sourceId: string) =>
  Object.values(downloadQueue$.get()).some(
    (e) => queuedMangaKey(e) === manga && e.source.id === sourceId,
  );
