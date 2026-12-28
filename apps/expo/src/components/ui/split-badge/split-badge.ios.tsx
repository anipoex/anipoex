import { Circle, HStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel as accessibilityLabelModifier,
  background,
  clipShape,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useWindowDimensions } from "react-native";
import { Text } from "@/components/native/swift-ui/text";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SEMANTIC_COLOR } from "../colors";
import { EnsureHost } from "../host";
import { Icon } from "../icon";
import type { SplitBadgeProps } from "./split-badge";

/** Square segments in one capsule: only its ends round. */
export function SplitBadge({ segments, accessibilityLabel }: SplitBadgeProps) {
  // Grows with the caption beside it, as `badgeWidth` counts it.
  const iconSize = 10 * useWindowDimensions().fontScale;
  const colors = useThemeColor(
    segments.flatMap(({ color, dot }) => [
      SEMANTIC_COLOR[color].token.fill,
      SEMANTIC_COLOR[color].token.label,
      SEMANTIC_COLOR[dot ?? color].token.fill,
    ]),
  );
  return (
    <EnsureHost matchContents>
      <HStack
        spacing={0}
        modifiers={[
          clipShape("capsule"),
          ...(accessibilityLabel
            ? [
                accessibilityElement("ignore"),
                accessibilityLabelModifier(accessibilityLabel),
              ]
            : []),
        ]}
      >
        {segments.map(({ color, icon, label, dot }, i) => (
          <HStack
            key={`${color}-${label}`}
            spacing={2}
            modifiers={[
              padding({ horizontal: 6, vertical: 2 }),
              background(colors[i * 3]),
              foregroundStyle(colors[i * 3 + 1]),
            ]}
          >
            {dot && (
              <Circle
                modifiers={[
                  frame({ width: 6, height: 6 }),
                  foregroundStyle(colors[i * 3 + 2]),
                ]}
              />
            )}
            {icon && (
              <Icon name={icon} size={iconSize} color={colors[i * 3 + 1]} />
            )}
            <Text
              textStyle="caption"
              weight="medium"
              modifiers={[lineLimit(1), minimumScaleFactor(0.7)]}
            >
              {label}
            </Text>
          </HStack>
        ))}
      </HStack>
    </EnsureHost>
  );
}
