import { Box, Checkbox, Shape, Surface } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  matchParentSize,
  paddingAll,
  Shapes,
  semantics,
  size,
  testID as testIDModifier,
  toggleable,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { COVER_RADIUS } from "@/features/manga/components/manga-card/constants";
import { select$, toggleSelect } from "@/features/manga/state/select-mode";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { SelectMarkProps } from "./select-mark";

const radius = COVER_RADIUS.android;

/**
 * Over the cover, sized to it: it takes the tap in the Over layout; in Split
 * and Below the card's ripple layer above it does, with the same toggle.
 */
export function SelectMark({ id, label, testID }: SelectMarkProps) {
  const selected = useValue(() => !!select$.ids[id].get());
  const primary = useThemeColor("primary");
  const corners = {
    topStart: radius,
    topEnd: radius,
    bottomStart: radius,
    bottomEnd: radius,
  };

  return (
    <Surface
      color="#00000000"
      shape={Shape.RoundedCorner({ cornerRadii: corners })}
      border={selected ? { width: 3, color: primary } : undefined}
      modifiers={[
        matchParentSize(),
        ...(label ? [semantics({ contentDescription: label })] : []),
        ...(testID ? [testIDModifier(testID)] : []),
        // A checked Surface has no role: TalkBack never said "Check box".
        clip(Shapes.RoundedCorner(radius)),
        toggleable(selected, () => toggleSelect(id), { role: "checkbox" }),
      ]}
    >
      {/* The Surface stretches this Box over the cover; the inner one hugs. */}
      <Box modifiers={[paddingAll(1)]}>
        <Box contentAlignment="center">
          {/* As on iOS: M3's grey box vanished on dark covers. */}
          <Box
            modifiers={[
              size(18, 18),
              clip({ type: "roundedCorner", radius: 2 }),
              background("#0000004d"),
            ]}
          />
          <Checkbox
            value={selected}
            colors={{ checkedColor: primary, uncheckedColor: "#ffffff" }}
          />
        </Box>
      </Box>
    </Surface>
  );
}
