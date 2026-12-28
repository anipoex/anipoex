import { View } from "react-native";
import type { HiddenRangeProps } from "./hidden-range";

const RING =
  "rounded-lg has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-4 has-[input:focus-visible]:ring-offset-background";

/**
 * A visually hidden range input driving the control it wraps: PanelUI's rating
 * takes no keyboard focus on web, and the input gets arrows, Home/End and Page.
 */
export function HiddenRange({
  value,
  min,
  max,
  step,
  label,
  onChange,
  children,
}: HiddenRangeProps) {
  return (
    <View className={RING}>
      <input
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className="sr-only"
      />
      <View aria-hidden>{children}</View>
    </View>
  );
}
