import { Box, Column } from "@expo/ui/jetpack-compose";
import {
  background,
  clickable,
  clip,
  matchParentSize,
  Shapes,
  semantics,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Image } from "@/components/native/jetpack-compose/image";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { openExternal } from "@/utils/open-external";
import { THUMB_HEIGHT } from "../../../constants";
import type { CommentImageProps } from "./comment-image";
import { FAILED } from "./constants";
import { useLoadState } from "./hooks/use-load-state";

export function CommentImage({ url }: CommentImageProps) {
  const m3 = useThemeM3Colors();
  const { state, onLoad, onError } = useLoadState(url);
  return (
    <Box
      contentAlignment="center"
      modifiers={[
        size(THUMB_HEIGHT * 1.6, THUMB_HEIGHT),
        clip(Shapes.RoundedCorner(12)),
        background(
          state === "loaded" ? "#00000000" : m3.surfaceContainerHighest,
        ),
        clickable(() => openExternal(url)),
        semantics({
          contentDescription: state === "failed" ? FAILED : "Image",
        }),
        clearAndSetSemantics(),
      ]}
    >
      {state === "failed" ? (
        <Column
          horizontalAlignment="center"
          verticalArrangement={{ spacedBy: 6 }}
        >
          <Icon name={Icons.imageOff} size={24} color={m3.onSurfaceVariant} />
          <Text
            style={{ typography: "labelMedium" }}
            color={m3.onSurfaceVariant}
          >
            {FAILED}
          </Text>
        </Column>
      ) : (
        <Image
          source={{ uri: url }}
          contentFit="contain"
          onLoad={onLoad}
          onError={onError}
          modifiers={[matchParentSize()]}
        />
      )}
    </Box>
  );
}
