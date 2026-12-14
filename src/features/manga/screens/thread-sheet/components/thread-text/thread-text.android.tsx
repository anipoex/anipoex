// biome-ignore lint/style/noRestrictedImports: a span takes its own style, which the house Text sets
import { Box, Column, Row, Text as Span } from "@expo/ui/jetpack-compose";
import {
  background,
  clickable,
  fillMaxWidth,
  height,
  semantics,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { Image } from "@/components/native/jetpack-compose/image";
import { Text } from "@/components/native/jetpack-compose/text";
import type { Span as SpanData } from "@/features/manga/utils/anilist-markdown";
import { useFontFamily } from "@/hooks/use-font";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { openExternal } from "@/utils/open-external";
import { THUMB_HEIGHT } from "../../constants";
import { SPOILER, visibleSpans } from "../../utils/spans";
import type { ThreadTextProps } from "./thread-text";

/** A comment's AniList markdown as Compose text; images open on a tap. */
export function ThreadText({ blocks, revealed }: ThreadTextProps) {
  const m3 = useThemeM3Colors();
  const bold = useFontFamily("bold");

  const span = (data: SpanData, j: number) => (
    <Span
      key={j}
      color={
        data.href
          ? m3.primary
          : data.spoiler && !revealed
            ? m3.onSurfaceVariant
            : undefined
      }
      style={{
        ...((data.bold || (data.spoiler && data.text === SPOILER)) && {
          fontFamily: bold,
        }),
        ...(data.italic && { fontStyle: "italic" }),
        ...((data.href || data.strike) && {
          textDecoration: data.strike ? "lineThrough" : "underline",
        }),
      }}
    >
      {data.text}
    </Span>
  );

  return (
    <Column verticalArrangement={{ spacedBy: 6 }} modifiers={[fillMaxWidth()]}>
      {blocks.map((block, i) =>
        block.kind === "image" ? (
          block.spoiler && !revealed ? (
            <Text
              // biome-ignore lint/suspicious/noArrayIndexKey: the blocks never move.
              key={i}
              style={{ typography: "bodyMedium", fontWeight: "700" }}
              color={m3.onSurfaceVariant}
            >
              {SPOILER}
            </Text>
          ) : (
            <Image
              // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
              key={i}
              source={{ uri: block.url }}
              contentFit="contain"
              modifiers={[
                width(THUMB_HEIGHT * 1.6),
                height(THUMB_HEIGHT),
                clickable(() => openExternal(block.url)),
                semantics({ contentDescription: "Image" }),
              ]}
            />
          )
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
          <Row key={i} horizontalArrangement={{ spacedBy: 8 }}>
            {block.kind === "quote" && (
              <Box
                modifiers={[
                  width(3),
                  height(20),
                  background(m3.outlineVariant),
                ]}
              />
            )}
            <Text
              style={{ typography: "bodyMedium" }}
              color={
                block.kind === "quote" ? m3.onSurfaceVariant : m3.onSurface
              }
            >
              {visibleSpans(block.spans, revealed).map(span)}
            </Text>
          </Row>
        ),
      )}
    </Column>
  );
}
