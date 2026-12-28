import { Icons } from "@/components/ui/icon";
import type {
  MenuAction,
  MenuItem,
  MenuItemDialogConfig,
} from "@/components/ui/menu";
import type { DownloadState } from "@/features/downloads";
import { cancelQueueItems } from "@/features/downloads/utils/cancel-items";

export const DELETE_DIALOG: MenuItemDialogConfig = {
  title: "Delete download",
  description: "Delete this chapter's download?",
  confirmLabel: "Delete",
};

export const DELETE_ALL_DIALOG: MenuItemDialogConfig = {
  title: "Delete all of this manga's downloads?",
  description: "Removes its downloaded chapters from this source.",
  confirmLabel: "Delete all",
};

const LABELS: Record<DownloadState, string> = {
  none: "Download chapter",
  queued: "Download queued: chapter",
  running: "Downloading chapter",
  paused: "Resume download of chapter",
  failed: "Retry download of chapter",
  local: "Downloaded chapter",
  cloud: "In the cloud: chapter",
};

/** Running and paused draw their progress instead. */
export const STATE_ICONS = {
  none: Icons.download,
  queued: Icons.hourglass,
  failed: Icons.error,
  local: Icons.downloaded,
  cloud: Icons.cloud,
};

/** The row button's accessibility label. */
export const downloadLabel = (state: DownloadState, title: string) =>
  `${LABELS[state]} ${title}`;

export interface DownloadActions {
  download: () => void;
  cancel: () => void;
  retry: () => void;
  pause: () => void;
  resume: () => void;
  remove: () => void;
  /** This manga's downloads from this source. */
  removeAll: () => void;
  /** This manga's chapters from this source. */
  cancelGroup: () => void;
  cancelAll: () => void;
  /** Set while the row shows a saved page. */
  clearPage?: () => void;
}

/** `confirm: false` leaves the dialog to the caller (an iOS swipe opens it too). */
function deleteItem(
  label: string,
  dialogConfig: MenuItemDialogConfig,
  onPress: () => void,
  confirm: boolean,
): MenuAction {
  const row = { label, icon: Icons.trash, destructive: true, onPress };
  return confirm ? { ...row, onPressMode: "dialog", dialogConfig } : row;
}

/** The chapter's own rows in this state: an iOS swipe shows these. */
export function chapterItems(
  state: DownloadState,
  actions: DownloadActions,
  confirm = true,
): MenuAction[] {
  const cancel = {
    label: "Cancel download",
    icon: Icons.close,
    onPress: actions.cancel,
  };
  switch (state) {
    case "none":
      return [
        { label: "Download", icon: Icons.download, onPress: actions.download },
      ];
    case "queued":
      return [cancel];
    case "running":
      return [
        { label: "Pause download", icon: Icons.pause, onPress: actions.pause },
        cancel,
      ];
    case "paused":
      return [
        { label: "Resume download", icon: Icons.play, onPress: actions.resume },
        cancel,
      ];
    case "failed":
      return [
        {
          label: "Retry download",
          icon: Icons.refresh,
          onPress: actions.retry,
        },
        cancel,
      ];
    default:
      return [
        deleteItem("Delete download", DELETE_DIALOG, actions.remove, confirm),
      ];
  }
}

/**
 * The whole menu: the chapter's rows, those for its manga's downloads or the
 * queue, and the saved page's.
 */
export function downloadItems(
  state: DownloadState,
  actions: DownloadActions,
  confirm = true,
): MenuItem[] {
  const items: MenuItem[] = chapterItems(state, actions, confirm);
  if (state === "local" || state === "cloud")
    items.push(
      deleteItem(
        "Delete all downloads",
        DELETE_ALL_DIALOG,
        actions.removeAll,
        confirm,
      ),
    );
  else if (state !== "none")
    items.push({
      items: cancelQueueItems(actions.cancelGroup, actions.cancelAll),
    });
  if (actions.clearPage)
    items.push({
      items: [
        {
          label: "Clear page progress",
          icon: Icons.undo,
          onPress: actions.clearPage,
        },
      ],
    });
  return items;
}
