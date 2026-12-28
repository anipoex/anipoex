import { Circle, HStack, RoundedRectangle, VStack } from "@expo/ui/swift-ui";
import {
  Animation,
  accessibilityElement,
  accessibilityLabel,
  animation,
  foregroundStyle,
  frame,
  onAppear,
  opacity,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { EnsureHost } from "@/components/ui/host";
import type { RowsSkeletonProps } from "./rows-skeleton";
import { lineCount, range } from "./utils";

const FILL = foregroundStyle({ type: "hierarchical", style: "quaternary" });
// The web Skeleton's pulse.
// shortcut: @expo/ui has no repeatForever; 999 halves last ~12 min.
const PULSE = Animation.easeInOut({ duration: 0.7 }).repeat({
  repeatCount: 999,
  autoreverses: true,
});

const bar = (key: number, maxWidth?: number) => (
  <RoundedRectangle
    key={key}
    cornerRadius={4}
    modifiers={[
      FILL,
      frame({ maxWidth: maxWidth ?? Infinity, minHeight: 12, maxHeight: 12 }),
    ]}
  />
);

/** Pulsing rows, still under Reduce Motion; one "Loading" for VoiceOver. */
export function RowsSkeleton({ label, rows = 3, post }: RowsSkeletonProps) {
  const reducedMotion = useReducedMotion();
  const [dim, setDim] = useState(false);
  return (
    <EnsureHost matchContents>
      <VStack
        alignment="leading"
        spacing={20}
        modifiers={[
          padding({ all: 16 }),
          opacity(reducedMotion ? 0.7 : dim ? 0.45 : 1),
          animation(PULSE, dim),
          onAppear(() => setDim(true)),
          accessibilityElement("ignore"),
          accessibilityLabel(label),
        ]}
      >
        {range(rows).map((row) => {
          const lines = lineCount(row, post);
          return (
            <HStack key={row} alignment="top" spacing={12}>
              <Circle modifiers={[FILL, frame({ width: 32, height: 32 })]} />
              <VStack
                alignment="leading"
                spacing={8}
                modifiers={[padding({ top: 4 })]}
              >
                {bar(-1, 120)}
                {range(lines).map((line) =>
                  bar(line, line === lines - 1 ? 200 : undefined),
                )}
              </VStack>
            </HStack>
          );
        })}
      </VStack>
    </EnsureHost>
  );
}
