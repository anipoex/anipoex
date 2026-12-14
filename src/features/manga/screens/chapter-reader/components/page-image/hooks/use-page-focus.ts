import { useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Platform,
  type View,
} from "react-native";

// Past this the reader may have moved on: native can't tell, so focus stays.
const WAIT_MS = 5000;

/**
 * Hands focus to a page whose Retry just loaded it, since that Retry is gone.
 * `onLoaded` says whether focus moved, so the page's own name isn't said twice.
 */
export function usePageFocus() {
  const ref = useRef<View>(null);

  const onLoaded = (waited: number) => {
    if (Platform.OS !== "web") {
      if (waited > WAIT_MS) return false;
      const tag = findNodeHandle(ref.current);
      if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
      return !!tag;
    }
    // From <body>, where the gone Retry left it, not from where the reader went
    if (document.activeElement !== document.body) return false;
    (ref.current as unknown as HTMLElement | null)?.focus({
      preventScroll: true,
    });
    return true;
  };

  return { ref, onLoaded };
}
