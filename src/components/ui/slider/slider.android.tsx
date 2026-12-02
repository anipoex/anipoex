import { Slider as ComposeSlider } from "@expo/ui/jetpack-compose";
import { EnsureHost } from "../host";
import type { SliderProps } from "./slider";

/**
 * Compose's `steps` counts stops *between* the ends and it reports the raw drag
 * position: hence both maths. It can't name the control, so `label` is unused.
 * @see https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/slider/
 */
export function Slider({
  value,
  defaultValue,
  min = 0,
  max = 1,
  step,
  onValueChange,
  disabled = false,
}: SliderProps) {
  const current = value ?? defaultValue ?? min;

  return (
    <EnsureHost matchContents={{ vertical: true }} className="w-full">
      <ComposeSlider
        value={current}
        min={min}
        max={max}
        steps={step ? Math.max(0, Math.round((max - min) / step) - 1) : 0}
        enabled={!disabled}
        onValueChange={(next) =>
          onValueChange?.(
            step ? Math.round((next - min) / step) * step + min : next,
          )
        }
      />
    </EnsureHost>
  );
}
