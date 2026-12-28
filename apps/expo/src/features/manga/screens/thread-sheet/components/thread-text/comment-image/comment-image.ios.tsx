import { Button, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeColor } from "@/hooks/use-theme-color";
import { openExternal } from "@/utils/open-external";
import { THUMB_HEIGHT } from "../../../constants";
import type { CommentImageProps } from "./comment-image";
import { FAILED } from "./constants";
import { useLoadState } from "./hooks/use-load-state";

export function CommentImage({ url }: CommentImageProps) {
  const muted = useThemeColor("muted");
  const { state, onLoad, onError } = useLoadState(url);
  return (
    <Button
      onPress={() => openExternal(url)}
      modifiers={[
        buttonStyle("plain"),
        accessibilityLabel(state === "failed" ? FAILED : "Image"),
      ]}
    >
      <ZStack
        modifiers={[
          frame({ width: THUMB_HEIGHT * 1.6, height: THUMB_HEIGHT }),
          ...(state === "loaded" ? [] : [background(muted)]),
          clipShape("roundedRectangle", 12),
          contentShape(shapes.rectangle()),
        ]}
      >
        {state === "failed" ? (
          <VStack spacing={6} modifiers={[accessibilityHidden()]}>
            <Icon name={Icons.imageOff} size={24} muted />
            <Text
              textStyle="footnote"
              modifiers={[foregroundStyle("secondary")]}
            >
              {FAILED}
            </Text>
          </VStack>
        ) : (
          <Image
            source={{ uri: url }}
            contentFit="contain"
            onLoad={onLoad}
            onError={onError}
            modifiers={[
              frame({ width: THUMB_HEIGHT * 1.6, height: THUMB_HEIGHT }),
            ]}
          />
        )}
      </ZStack>
    </Button>
  );
}
