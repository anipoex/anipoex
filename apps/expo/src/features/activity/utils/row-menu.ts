import { Icons } from "@/components/ui/icon";
import type {
  MenuAction,
  MenuItem,
  MenuItemDialogConfig,
} from "@/components/ui/menu";
import type { UnsentAction } from "./unsent";

export const DISCARD_DIALOG: MenuItemDialogConfig = {
  title: "Discard this progress?",
  confirmLabel: "Discard",
};

/**
 * `discard` drops the change once confirmed; with `ownDialog` it opens the
 * row's dialog, which an iOS swipe opens too.
 */
export function discardItem(
  discard: () => void,
  ownDialog = false,
): MenuAction {
  const row = {
    label: "Discard",
    icon: Icons.trash,
    destructive: true,
    onPress: discard,
  };
  return ownDialog
    ? row
    : { ...row, onPressMode: "dialog", dialogConfig: DISCARD_DIALOG };
}

export const unsentMenu = (
  action: UnsentAction,
  discard: () => void,
  ownDialog?: boolean,
): MenuItem[] => [action, discardItem(discard, ownDialog)];
