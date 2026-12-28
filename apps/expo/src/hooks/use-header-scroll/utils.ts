import type { NativeScrollEvent } from "react-native";

/**
 * Collapsing gives the large title's row back to the scroller, so the content
 * must overflow *once collapsed* (UIKit's rule), or the header oscillates.
 */
export function collapses(
  { contentOffset, contentSize, layoutMeasurement }: NativeScrollEvent,
  { collapsed, givesBack }: { collapsed: boolean; givesBack: number },
) {
  // A collapsed scroller already counts that row: both cases, one viewport.
  const height = layoutMeasurement.height + (collapsed ? 0 : givesBack);

  return contentSize.height > height && contentOffset.y > 0;
}
