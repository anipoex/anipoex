import { Box, Column, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  fillMaxWidth,
  height,
  padding,
  Shapes,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { SectionHeader } from "@/components/native/jetpack-compose/section-header";
import { SECTIONS } from "@/features/home/constants";
import { useSidePadding } from "@/hooks/use-side-padding";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { SectionPlaceholderProps } from "./section-placeholder";

/** Covers-to-be while the sections load. */
export function SectionPlaceholder({ id }: SectionPlaceholderProps) {
  const m3 = useThemeM3Colors();
  const sides = useSidePadding();
  const { title, kind } = SECTIONS[id];
  const wide = kind === "read-next";

  return (
    <Column>
      <SectionHeader title={title} />
      <Row
        horizontalArrangement={{ spacedBy: 8 }}
        modifiers={[padding(sides.start, 0, sides.end, 0)]}
      >
        {(kind === "reading" ? [0] : wide ? [0, 1] : [0, 1, 2, 3]).map((i) => (
          <Box
            key={i}
            modifiers={[
              kind === "reading"
                ? fillMaxWidth()
                : wide
                  ? size(296, 184)
                  : size(112, 168),
              ...(kind === "reading" ? [height(118)] : []),
              clip(Shapes.RoundedCorner(20)),
              background(m3.surfaceContainer),
            ]}
          />
        ))}
      </Row>
    </Column>
  );
}
