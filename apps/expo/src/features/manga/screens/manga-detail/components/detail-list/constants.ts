import { listRowInsets } from "@expo/ui/swift-ui/modifiers";

/** A row edge to edge: the iOS list's own insets off. */
export const NO_INSETS = listRowInsets({
  top: 0,
  leading: 0,
  bottom: 0,
  trailing: 0,
});
