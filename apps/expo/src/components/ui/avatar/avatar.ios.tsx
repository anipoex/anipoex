import { ZStack } from "@expo/ui/swift-ui";
import { background, clipShape, frame } from "@expo/ui/swift-ui/modifiers";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { AvatarProps } from "./avatar";
import { AVATAR_SIZE } from "./constants";

export function Avatar({
  src,
  name,
  size = "md",
  background: fill,
}: AvatarProps) {
  const overlay = useThemeColor("overlay");
  const side = AVATAR_SIZE[size];
  return (
    <ZStack
      modifiers={[
        frame({ width: side, height: side }),
        background(fill ?? overlay),
        clipShape("circle"),
      ]}
    >
      {src ? (
        <Image source={{ uri: src }} />
      ) : name !== undefined ? (
        <Text textStyle="headline">{name[0]?.toUpperCase() ?? "?"}</Text>
      ) : null}
    </ZStack>
  );
}
