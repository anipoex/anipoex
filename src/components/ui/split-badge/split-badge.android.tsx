import { Box, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  defaultMinSize,
  padding,
  Shapes,
  semantics,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { useWindowDimensions } from "react-native";
import { Text } from "@/components/native/jetpack-compose/text";
import { useColors } from "../badge/badge.android";
import { EnsureHost } from "../host";
import { Icon } from "../icon";
import type { BadgeSegment, SplitBadgeProps } from "./split-badge";

/** One segment: its own hook call, since the segments vary in number. */
function Segment({ color, icon, label, dot }: BadgeSegment) {
  const { container, content } = useColors(color);
  const { container: dotColor } = useColors(dot ?? color);
  // Grows with the label beside it, as `badgeWidth` counts it.
  const iconSize = 11 * useWindowDimensions().fontScale;
  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: 2 }}
      modifiers={[
        defaultMinSize({ minHeight: 16 }),
        ...(container ? [background(container)] : []),
        padding(4, 0, 4, 0),
      ]}
    >
      {dot && dotColor && (
        <Box
          modifiers={[size(6, 6), clip(Shapes.Circle), background(dotColor)]}
        />
      )}
      {icon && <Icon name={icon} size={iconSize} color={content} />}
      {/* Drawn even empty: its line sets the pill's height for every segment. */}
      <Text style={{ typography: "labelSmall" }} color={content} maxLines={1}>
        {label}
      </Text>
    </Row>
  );
}

/** M3's large badge, 16dp or taller with the font, cut into segments. */
export function SplitBadge({ segments, accessibilityLabel }: SplitBadgeProps) {
  return (
    <EnsureHost matchContents>
      <Row
        verticalAlignment="center"
        modifiers={[
          clip(Shapes.Circle),
          ...(accessibilityLabel
            ? [semantics({ contentDescription: accessibilityLabel })]
            : []),
        ]}
      >
        {segments.map((segment) => (
          <Segment key={`${segment.color}-${segment.label}`} {...segment} />
        ))}
      </Row>
    </EnsureHost>
  );
}
