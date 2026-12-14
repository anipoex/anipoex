import { Image } from "expo-image";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { View } from "react-native";
import type { Block, Span } from "@/features/manga/utils/anilist-markdown";
import { THUMB_HEIGHT } from "../../constants";
import { SPOILER, visibleSpans } from "../../utils/spans";

export interface ThreadTextProps {
  blocks: Block[];
  /** Spoilers show their text; otherwise each run says "Spoiler". */
  revealed: boolean;
}

function SpanText({ span }: { span: Span }) {
  const className = cn(
    span.bold && "font-bold",
    span.italic && "italic",
    span.strike && "line-through",
    span.spoiler && span.text === SPOILER && "bg-muted rounded px-1",
  );
  return span.href ? (
    <a
      href={span.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("text-primary underline", className)}
    >
      {span.text}
    </a>
  ) : (
    <span className={className}>{span.text}</span>
  );
}

/** A comment's AniList markdown: paragraphs, quotes, images, links. */
export function ThreadText({ blocks, revealed }: ThreadTextProps) {
  return (
    <View className="gap-2">
      {blocks.map((block, i) =>
        block.kind === "image" ? (
          block.spoiler && !revealed ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: the blocks never move.
            <Typography key={i} type="body-sm" muted>
              {SPOILER}
            </Typography>
          ) : (
            <a
              // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
              key={i}
              href={block.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Image, opens it"
              className="self-start"
            >
              <Image
                source={{ uri: block.url }}
                contentFit="contain"
                style={{ height: THUMB_HEIGHT, width: THUMB_HEIGHT * 1.6 }}
              />
            </a>
          )
        ) : (
          <Typography
            // biome-ignore lint/suspicious/noArrayIndexKey: same as above.
            key={i}
            type="body-sm"
            className={cn(
              "break-words whitespace-pre-wrap",
              block.kind === "quote" &&
                "border-border text-muted-foreground border-s-2 ps-3",
            )}
          >
            {visibleSpans(block.spans, revealed).map((span, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the spans never move.
              <SpanText key={j} span={span} />
            ))}
          </Typography>
        ),
      )}
    </View>
  );
}
