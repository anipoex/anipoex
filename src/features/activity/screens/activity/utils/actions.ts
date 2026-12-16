import {
  cancelAllDownloads,
  cancelDownload,
  cancelGroupDownloads as cancelGroup,
  moveUp as moveDownloadUp,
  pauseDownload,
  pauseDownloads,
  resumeDownload,
  resumeDownloads,
  retryDownload,
} from "@/features/downloads";
import { activeScans$ } from "@/features/manga/state/active-scans";
import {
  libraryScan$,
  retryAllSkipped,
  retrySkipped,
  scanReading,
  stopReadingScan,
} from "@/features/manga/state/library-scan";
import { stopScan, stopScanAll } from "@/features/manga/state/probes";
import {
  clearQueue,
  removeFromQueue,
  scanNext,
} from "@/features/manga/state/reading-queue";
import { mangaKey } from "@/features/manga/utils/manga-key";

export {
  cancelAllDownloads,
  cancelDownload,
  clearQueue,
  moveDownloadUp,
  pauseDownload,
  pauseDownloads,
  removeFromQueue,
  resumeDownload,
  resumeDownloads,
  retryAllSkipped,
  retryDownload,
  retrySkipped,
  scanNext,
};

/** Download groups carry the AniList id their queue entries store. */
export const cancelGroupDownloads = (mangaId: number, sourceId: string) =>
  cancelGroup(mangaKey("anilist", mangaId), sourceId);

export const stopManga = (mangaId: number) =>
  stopScanAll(mangaKey("anilist", mangaId));

export const stopSource = (mangaId: number, sourceId: string) =>
  stopScan(mangaKey("anilist", mangaId), sourceId);

/** The Reading scan and every rescan. */
export function stopAll() {
  if (libraryScan$.peek()) stopReadingScan();
  for (const { key } of Object.values(activeScans$.peek())) stopScanAll(key);
}

export function startReadingScan() {
  void scanReading();
}
