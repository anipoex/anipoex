import { createModifierWithEventListener } from "@expo/ui/jetpack-compose/modifiers";

type RepeatEvent = "start" | "repeat";

/**
 * SwiftUI's `buttonRepeatBehavior` for Compose (`modules/modifiers`), which
 * can't rerun `onClick`: `start` on press, then `repeat` every 80ms after 400ms.
 */
export const buttonRepeatBehavior = (onEvent: (type: RepeatEvent) => void) =>
  createModifierWithEventListener(
    "buttonRepeatBehavior",
    ({ type }: { type: RepeatEvent }) => onEvent(type),
  );
