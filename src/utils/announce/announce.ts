import { AccessibilityInfo } from "react-native";

/** Has the screen reader say `message`, wherever focus is. */
export function announce(message: string) {
  AccessibilityInfo.announceForAccessibility(message);
}
