import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";

/** The overview menu's one row, confirmed in a dialog before it runs. */
export function removeItem(
  onRemove: () => void,
  disabled: boolean,
  note?: string,
): MenuItem {
  return {
    label: "Remove from list",
    icon: Icons.trash,
    onPress: onRemove,
    onPressMode: "dialog",
    dialogConfig: {
      title: "Remove from list?",
      description: ["This action cannot be undone.", note]
        .filter(Boolean)
        .join(" "),
      confirmLabel: "Remove",
    },
    destructive: true,
    disabled,
  };
}
