import { AccessibilityInfo } from "react-native";

export interface AnnounceOptions {
  /**
   * Said after what the reader is saying, not over it.
   * @platform ios
   */
  queue?: boolean;
}

/** Has the screen reader say `message`, wherever focus is. */
export function announce(message: string, { queue }: AnnounceOptions = {}) {
  AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue });
}
