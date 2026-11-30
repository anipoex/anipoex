import { createModifierWithEventListener } from "@expo/ui/jetpack-compose/modifiers";

/** A tween fade that reports its end, from `modules/modifiers`. */
export const animatedAlpha = (
  alpha: number,
  durationMillis: number,
  onFinished: (alpha: number) => void,
) =>
  createModifierWithEventListener(
    "animatedAlpha",
    ({ alpha }: { alpha: number }) => onFinished(alpha),
    { alpha, durationMillis },
  );
