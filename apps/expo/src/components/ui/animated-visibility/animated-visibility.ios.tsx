import { VStack } from "@expo/ui/swift-ui";
import {
  Animation,
  accessibilityHidden,
  animation,
  clipped,
  opacity,
} from "@expo/ui/swift-ui/modifiers";
import { useRef } from "react";
import { fold } from "@/components/native/swift-ui/fold";
import type { AnimatedVisibilityProps } from "./animated-visibility";

/**
 * SwiftUI animates a change only from a view that outlives it, so the content
 * stays mounted and it is this column's height that opens and closes.
 */
export function AnimatedVisibility({
  visible,
  children,
}: AnimatedVisibilityProps) {
  const last = useRef(children);
  if (visible) last.current = children;

  return (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[
        fold(visible),
        clipped(),
        // Two of these open and close at once; the fade blends the overlap.
        opacity(visible ? 1 : 0),
        // Clipping only hides it from the eye: VoiceOver would read what is
        // closed, and both copies a disclosure keeps mounted.
        accessibilityHidden(!visible),
        // Drawer-scale travel, on a curve that leaves the start instead of
        // front-loading it.
        animation(Animation.spring({ duration: 0.3, bounce: 0 }), visible),
      ]}
    >
      {last.current}
    </VStack>
  );
}
