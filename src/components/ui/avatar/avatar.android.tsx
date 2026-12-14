import { Box } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  matchParentSize,
  Shapes,
  size as sized,
} from "@expo/ui/jetpack-compose/modifiers";
import { Image } from "@/components/native/jetpack-compose/image";
import { Text } from "@/components/native/jetpack-compose/text";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { AvatarProps } from "./avatar";
import { AVATAR_SIZE } from "./constants";

export function Avatar({
  src,
  name,
  size = "md",
  background: fill,
  color,
}: AvatarProps) {
  const m3 = useThemeM3Colors();
  const side = AVATAR_SIZE[size];
  return (
    <Box
      contentAlignment="center"
      modifiers={[
        sized(side, side),
        clip(Shapes.Circle),
        background(fill ?? m3.surfaceContainerHighest),
      ]}
    >
      {src ? (
        <Image source={{ uri: src }} modifiers={[matchParentSize()]} />
      ) : name !== undefined ? (
        <Text style={{ typography: "titleMedium" }} color={color}>
          {name[0]?.toUpperCase() ?? "?"}
        </Text>
      ) : null}
    </Box>
  );
}
