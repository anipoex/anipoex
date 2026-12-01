import { router } from "expo-router";
import { useEffect } from "react";

/** Leaves a page this platform can't show for the screen under it. */
export function BackToIndex() {
  // Not <Redirect>: it replaces the page, stacking a second index on the
  // first. Not a dismiss to `/settings`: a cold link lands the page in Home's
  // stack, where there is none.
  useEffect(() => router.back(), []);
  return null;
}
