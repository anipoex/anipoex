import {
  Button,
  HStack,
  Rectangle,
  // biome-ignore lint/style/noRestrictedImports: spans must be @expo/ui's Text
  Text as Span,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  fixedSize,
  foregroundStyle,
  frame,
  italic,
  multilineTextAlignment,
  strikethrough,
  underline,
} from "@expo/ui/swift-ui/modifiers";
import { Image } from "@/components/native/swift-ui/image";
import { Text, useFont } from "@/components/native/swift-ui/text";
import type { Span as SpanData } from "@/features/manga/utils/anilist-markdown";
import { useThemeColor } from "@/hooks/use-theme-color";
import { openExternal } from "@/utils/open-external";
import { THUMB_HEIGHT } from "../../constants";
import { SPOILER, visibleSpans } from "../../utils/spans";
import type { ThreadTextProps } from "./thread-text";

const WRAP = fixedSize({ horizontal: false, vertical: true });

/** A comment's AniList markdown as SwiftUI text; images open on a tap. */
export function ThreadText({ blocks, revealed }: ThreadTextProps) {
  const [primary, border] = useThemeColor(["primary", "border"] as const);
  const bold = useFont("body", "bold");

  const span = (data: SpanData, j: number) => (
    <Span
      key={j}
      modifiers={[
        ...(data.bold || (data.spoiler && data.text === SPOILER) ? [bold] : []),
        ...(data.italic ? [italic()] : []),
        ...(data.strike
          ? [strikethrough({ isActive: true, pattern: "solid" })]
          : []),
        ...(data.href
          ? [
              foregroundStyle(primary),
              underline({ isActive: true, pattern: "solid" }),
            ]
          : []),
        ...(data.spoiler && !revealed ? [foregroundStyle("secondary")] : []),
      ]}
    >
      {data.text}
    </Span>
  );

  return (
    <VStack alignment="leading" spacing={6}>
      {blocks.map((block, i) =>
        block.kind === "image" ? (
          block.spoiler && !revealed ? (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: the blocks never move.
              key={i}
              weight="bold"
              modifiers={[foregroundStyle("secondary")]}
            >
              {SPOILER}
            </Text>
          ) : (
            <Button
              // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
              key={i}
              onPress={() => openExternal(block.url)}
              modifiers={[buttonStyle("plain"), accessibilityLabel("Image")]}
            >
              <Image
                source={{ uri: block.url }}
                contentFit="contain"
                modifiers={[
                  frame({ width: THUMB_HEIGHT * 1.6, height: THUMB_HEIGHT }),
                ]}
              />
            </Button>
          )
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
          <HStack key={i} spacing={8} modifiers={[WRAP]}>
            {block.kind === "quote" && (
              <Rectangle
                modifiers={[
                  frame({ minWidth: 3, maxWidth: 3, maxHeight: Infinity }),
                  foregroundStyle(border),
                ]}
              />
            )}
            <Text
              // Nested spans don't redraw a changed text: remount on reveal.
              key={String(revealed)}
              modifiers={[
                multilineTextAlignment("leading"),
                WRAP,
                ...(block.kind === "quote"
                  ? [foregroundStyle("secondary")]
                  : []),
              ]}
            >
              {visibleSpans(block.spans, revealed).map(span)}
            </Text>
          </HStack>
        ),
      )}
    </VStack>
  );
}
