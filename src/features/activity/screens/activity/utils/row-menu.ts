import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import type { QueuedDownload } from "@/features/downloads";
import { cancelQueueItems } from "@/features/downloads/utils/cancel-items";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import {
  cancelAllDownloads,
  cancelDownload,
  cancelGroupDownloads,
  moveDownloadUp,
  pauseDownload,
  removeFromQueue,
  resumeDownload,
  retryDownload,
  retrySkipped,
  scanNext,
  stopManga,
  stopSource,
} from "./actions";
import { toggleExpanded } from "./state";

/** A running manga's menu: the same on every platform. */
export function runningMenu(
  key: MangaKey,
  { expanded, open }: { expanded: boolean; open: () => void },
): MenuItem[] {
  return [
    { label: "Open manga", icon: Icons.openExternal, onPress: open },
    {
      label: expanded ? "Hide sources" : "Show sources",
      icon: Icons.list,
      onPress: () => toggleExpanded(key),
    },
    {
      label: "Stop this manga",
      icon: Icons.stop,
      destructive: true,
      onPress: () => stopManga(key),
    },
  ];
}

export function queuedMenu(id: string, open: () => void): MenuItem[] {
  return [
    { label: "Scan next", icon: Icons.moveToTop, onPress: () => scanNext(id) },
    { label: "Open manga", icon: Icons.openExternal, onPress: open },
    {
      label: "Remove from queue",
      icon: Icons.close,
      destructive: true,
      onPress: () => removeFromQueue(id),
    },
  ];
}

export function sourceMenu(key: MangaKey, sourceId: string): MenuItem[] {
  return [
    {
      label: "Stop this source",
      icon: Icons.stop,
      destructive: true,
      onPress: () => stopSource(key, sourceId),
    },
  ];
}

/** A download group's menu: one manga's chapters from one source. */
export function downloadGroupMenu(
  group: { mangaKey: MangaKey; sourceId: string; id: string },
  { expanded, open }: { expanded: boolean; open: () => void },
): MenuItem[] {
  return [
    { label: "Open manga", icon: Icons.openExternal, onPress: open },
    {
      label: expanded ? "Hide chapters" : "Show chapters",
      icon: Icons.list,
      onPress: () => toggleExpanded(group.id),
    },
    {
      items: cancelQueueItems(
        () => cancelGroupDownloads(group.mangaKey, group.sourceId),
        cancelAllDownloads,
      ),
    },
  ];
}

/** Takes what it shows as arguments: the Compiler caches a call on its inputs. */
export function downloadRowMenu(
  key: string,
  { state, canMoveUp }: { state: QueuedDownload["state"]; canMoveUp: boolean },
): MenuItem[] {
  const items: MenuItem[] = [];
  if (state === "queued" && canMoveUp)
    items.push({
      label: "Move up",
      icon: Icons.moveUp,
      onPress: () => moveDownloadUp(key),
    });
  if (state === "running")
    items.push({
      label: "Pause",
      icon: Icons.pause,
      onPress: () => pauseDownload(key),
    });
  if (state === "paused")
    items.push({
      label: "Resume",
      icon: Icons.play,
      onPress: () => resumeDownload(key),
    });
  if (state === "failed")
    items.push({
      label: "Retry",
      icon: Icons.refresh,
      onPress: () => retryDownload(key),
    });
  items.push({
    label: "Cancel",
    icon: Icons.close,
    destructive: true,
    onPress: () => cancelDownload(key),
  });
  return items;
}

export function skippedMenu(sourceId: string): MenuItem[] {
  return [
    {
      label: "Retry",
      icon: Icons.refresh,
      onPress: () => retrySkipped(sourceId),
    },
  ];
}
