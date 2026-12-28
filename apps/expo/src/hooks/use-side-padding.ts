import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";

/** A screen's side padding: the gutter, clear of a landscape cutout. */
export function useSidePadding() {
  const insets = useSafeAreaInsets();
  return { start: GUTTER + insets.left, end: GUTTER + insets.right };
}
