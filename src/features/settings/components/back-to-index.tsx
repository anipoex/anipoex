import { router } from "expo-router";
import { useEffect } from "react";

/** Leaves a page this platform can't show for the screen under it. */
export function BackToIndex() {
  // Not <Redirect>: it replaces the page, stacking a second index on the
  // first.
  useEffect(() => router.back(), []);
  return null;
}
