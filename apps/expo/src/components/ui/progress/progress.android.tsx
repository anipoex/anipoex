import { LinearProgressIndicator } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  height as heightModifier,
  testID as testIDModifier,
} from "@expo/ui/jetpack-compose/modifiers";
import { LinearWavyProgressIndicator } from "@/components/native/jetpack-compose/linear-wavy-progress-indicator";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { EnsureHost } from "../host";
import { TRACK_HEIGHT } from "./constants";
import type { ProgressProps } from "./progress";
import { fractionOf } from "./utils";

/**
 * `indicatorClassName` doesn't carry over: the platform draws the bar.
 *
 * @see https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/progress/
 */
export function Progress({
  value = 0,
  minValue = 0,
  maxValue = 100,
  indeterminate = false,
  color = "primary",
  size = "md",
  wavy = true,
  testID,
}: ProgressProps) {
  const m3 = useThemeM3Colors(color);
  const height = TRACK_HEIGHT[size];
  const fraction = fractionOf(value, minValue, maxValue);
  const Indicator = wavy
    ? LinearWavyProgressIndicator
    : LinearProgressIndicator;

  return (
    <EnsureHost matchContents={{ vertical: true }} className="w-full">
      <Indicator
        // Omitting the progress is what makes M3's own bar indeterminate.
        progress={indeterminate ? undefined : fraction}
        color={m3.primary}
        trackColor={m3.surfaceContainerHighest}
        modifiers={[
          fillMaxWidth(),
          heightModifier(height),
          ...(testID ? [testIDModifier(testID)] : []),
        ]}
      />
    </EnsureHost>
  );
}
