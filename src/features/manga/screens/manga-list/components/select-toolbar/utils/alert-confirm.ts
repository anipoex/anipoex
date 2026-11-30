import { Alert } from "react-native";
import type { Confirm } from "../hooks/use-select-actions";

/** iOS's confirm: the system alert, as SwiftUI's toolbar can't host a dialog. */
export const alertConfirm: Confirm = (
  { title, description, confirmLabel, destructive },
  onConfirm,
) =>
  Alert.alert(title, description, [
    { text: "Cancel", style: "cancel" },
    {
      text: confirmLabel,
      style: destructive ? "destructive" : "default",
      onPress: onConfirm,
    },
  ]);
