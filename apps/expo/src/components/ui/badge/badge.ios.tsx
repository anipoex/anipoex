import { Circle, HStack } from "@expo/ui/swift-ui";
import {
  background,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SEMANTIC_COLOR } from "../colors";
import { EnsureHost } from "../host";
import { Icon } from "../icon";
import type { BadgeProps } from "./badge";

/** Matches the `size-2` dot the shared Badge draws. */
const DOT = 8;

/**
 * A `Text` in a capsule: SwiftUI's own badge is a List/TabView modifier, not
 * a view.
 *
 * @see https://docs.expo.dev/versions/latest/sdk/ui/swift-ui/hstack/
 */
export function Badge({
  children,
  color = "secondary",
  icon,
  image,
  testID,
}: BadgeProps) {
  // No native badge to inherit from: `destructive` is the red it would be.
  const { token } = SEMANTIC_COLOR[color === "inherit" ? "destructive" : color];
  const [container, content] = useThemeColor([token.fill, token.label]);
  return (
    <EnsureHost matchContents>
      {icon ? (
        <HStack
          testID={testID}
          modifiers={[
            frame({ width: 20, height: 20 }),
            background(container, shapes.circle()),
          ]}
        >
          {image ? (
            <Image
              source={image}
              transition={0}
              modifiers={[frame({ width: 11, height: 11 })]}
            />
          ) : (
            <Icon name={icon} size={11} color={content} />
          )}
        </HStack>
      ) : children == null ? (
        <Circle
          testID={testID}
          modifiers={[
            frame({ width: DOT, height: DOT }),
            foregroundStyle(container),
          ]}
        />
      ) : (
        <HStack
          testID={testID}
          modifiers={[
            padding({ horizontal: 6, vertical: 2 }),
            background(container, shapes.capsule()),
            foregroundStyle(content),
          ]}
        >
          <Text
            textStyle="caption"
            weight="medium"
            // A long caption over a narrow cover shrinks rather than wraps.
            modifiers={[lineLimit(1), minimumScaleFactor(0.7)]}
          >
            {children}
          </Text>
        </HStack>
      )}
    </EnsureHost>
  );
}
