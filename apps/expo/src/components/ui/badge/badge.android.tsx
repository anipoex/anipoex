import { Badge as BadgeView } from "@expo/ui/jetpack-compose";
import {
  size,
  testID as testIDModifier,
} from "@expo/ui/jetpack-compose/modifiers";
import { Image } from "@/components/native/jetpack-compose/image";
import { Text } from "@/components/native/jetpack-compose/text";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { SEMANTIC_COLOR, type SemanticColor } from "../colors";
import { EnsureHost } from "../host";
import { Icon } from "../icon";
import type { BadgeProps } from "./badge";

const SHORT_TEXT = 4;

/**
 * The scheme's roles where M3 has one; `success`, `warning` and `info` seed
 * their own scheme, harmonized with the theme as M3 builds custom colors.
 */
export function useColors(color: SemanticColor | "inherit") {
  const custom = color === "success" || color === "warning" || color === "info";
  const m3 = useThemeM3Colors(
    custom ? SEMANTIC_COLOR[color].token.fill : "primary",
  );

  if (color === "inherit") return { container: undefined, content: undefined };
  if (color === "destructive")
    return { container: m3.error, content: m3.onError };
  // `secondary` is the neutral badge, so it takes the surface, not a role.
  if (color === "secondary")
    return { container: m3.surfaceContainerHighest, content: m3.onSurface };
  return { container: m3.primary, content: m3.onPrimary };
}

/** @see https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/badge/ */
export function Badge({
  children,
  color = "secondary",
  icon,
  image,
  testID,
}: BadgeProps) {
  const { container, content } = useColors(color);
  // Only a label ends in "…": a count must read whole, even at a large font.
  const long = typeof children === "string" && children.length > SHORT_TEXT;

  return (
    <EnsureHost matchContents>
      <BadgeView
        containerColor={container}
        contentColor={content}
        modifiers={testID ? [testIDModifier(testID)] : []}
      >
        {image ? (
          <Image source={image} transition={0} modifiers={[size(12, 12)]} />
        ) : icon ? (
          <Icon name={icon} size={12} color={content} />
        ) : children == null ? null : (
          // What the BadgeView itself sets: @expo/ui's Text never reads it.
          <Text
            style={{ typography: "labelSmall" }}
            maxLines={1}
            overflow={long ? "ellipsis" : undefined}
          >
            {children}
          </Text>
        )}
      </BadgeView>
    </EnsureHost>
  );
}
