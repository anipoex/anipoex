import { useRef } from "react";
import { AccessibilityInfo, Platform, type View } from "react-native";
import { mayTakeFocus } from "../utils";

/**
 * Hands focus to a page whose Retry just loaded it, since that Retry is gone.
 * `onLoaded` says whether focus moved, so the page's own name isn't said twice.
 */
export function usePageFocus() {
  const ref = useRef<View>(null);

  const onLoaded = (waited: number) => {
    if (Platform.OS !== "web") {
      if (!mayTakeFocus(waited) || !ref.current) return false;
      AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
      return true;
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
