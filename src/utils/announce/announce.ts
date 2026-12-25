import { AccessibilityInfo } from "react-native";

export interface AnnounceOptions {
  /**
   * Said after what the reader is saying, not over it.
   * @platform ios
   */
  queue?: boolean;
  /**
   * "high" isn't cut off by what the reader says next, a focus change included.
   * @platform ios
   */
  priority?: "high";
}

/** Has the screen reader say `message`, wherever focus is. */
export function announce(message: string, options: AnnounceOptions = {}) {
  AccessibilityInfo.announceForAccessibilityWithOptions(message, options);
}
