import {
  Background,
  Button,
  HStack,
  Rectangle,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { memo } from "react";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Avatar } from "@/components/ui/avatar";
import { Icon, Icons } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import {
  blocksOf,
  commentSpoken,
  hasSpoiler,
} from "@/features/manga/utils/threads";
import { useThemeColor } from "@/hooks/use-theme-color";
import { timeAgo } from "@/utils/time-ago";
import { INDENT, ROW_TOP } from "../../constants";
import { commentMenu } from "../../utils/comment-menu";
import { foldLabel } from "../../utils/fold";
import { guideSegments, type Segment } from "../../utils/guides";
import { ThreadText } from "../thread-text";
import type { CommentItemProps, FoldItemProps } from "./comment-item";

/** The row's lines, drawn behind it at its own size. */
function Guides({ segments }: { segments: Segment[] }) {
  const color = useThemeColor("border");
  return (
    <ZStack
      alignment="topLeading"
      modifiers={[
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: "topLeading",
        }),
        padding({ leading: 16 }),
      ]}
    >
      {segments.map((segment, i) => (
        <Rectangle
          // biome-ignore lint/suspicious/noArrayIndexKey: a row's segments never move.
          key={i}
          modifiers={[
            segment.height === "fill"
              ? frame({
                  minWidth: segment.width,
                  maxWidth: segment.width,
                  maxHeight: Infinity,
                })
              : frame({ width: segment.width, height: segment.height }),
            foregroundStyle(color),
            padding({ leading: segment.x, top: segment.y }),
          ]}
        />
      ))}
    </ZStack>
  );
}

/** A row of the thread's `List`: one VoiceOver element; its links are in its menu. */
export const CommentItem = memo(function CommentItem({
  node,
  indent,
  guides,
  opens,
  replyTo,
  parent,
  revealed,
  onToggleSpoilers,
}: CommentItemProps) {
  const blocks = blocksOf(node.comment);
  const spoiler = hasSpoiler(blocks);
  return (
    <ContextMenu items={commentMenu(node, revealed)}>
      <Background alignment="topLeading">
        <HStack
          alignment="top"
          spacing={8}
          modifiers={[
            padding({
              top: ROW_TOP,
              bottom: 8,
              leading: 16 + indent * INDENT,
              trailing: 16,
            }),
            ...ROW_FILL,
          ]}
        >
          <VStack modifiers={[accessibilityHidden(true)]}>
            <Avatar
              src={node.user.avatar}
              name={node.user.name}
              size={indent === 0 ? "sm" : "xs"}
            />
          </VStack>
          <VStack
            alignment="leading"
            spacing={4}
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            <VStack
              alignment="leading"
              spacing={4}
              modifiers={[
                accessibilityElement("ignore"),
                accessibilityLabel(commentSpoken(node, parent, revealed)),
              ]}
            >
              <Text textStyle="subheadline" modifiers={[lineLimit(1)]}>
                {`${node.user.name}${replyTo ? ` · @${replyTo}` : ""} · ${timeAgo(node.createdAt)}`}
              </Text>
              <ThreadText blocks={blocks} revealed={revealed} />
            </VStack>
            <HStack spacing={12}>
              {node.likeCount > 0 && (
                <HStack spacing={4} modifiers={[accessibilityHidden(true)]}>
                  <Icon name={Icons.thumbUp} size={13} muted />
                  <Text
                    textStyle="footnote"
                    modifiers={[foregroundStyle("secondary")]}
                  >
                    {String(node.likeCount)}
                  </Text>
                </HStack>
              )}
              {spoiler && (
                <Button
                  label={revealed ? "Hide spoiler" : "Show spoiler"}
                  onPress={() => onToggleSpoilers(node.id)}
                  modifiers={[buttonStyle("borderless")]}
                />
              )}
            </HStack>
          </VStack>
        </HStack>
        <Background.Content>
          <Guides segments={guideSegments(indent, guides, opens)} />
        </Background.Content>
      </Background>
    </ContextMenu>
  );
});

/** "View N more replies", then "Hide replies": a button with a Collapsed or Expanded state. */
export const FoldItem = memo(function FoldItem({
  rootId,
  count,
  open,
  indent,
  guides,
  onToggle,
}: FoldItemProps) {
  return (
    <Background alignment="topLeading">
      <Button
        onPress={() => onToggle(rootId, count)}
        modifiers={[
          buttonStyle("borderless"),
          accessibilityValue(open ? "Expanded" : "Collapsed"),
          accessibilityHint(
            open
              ? "Hides the rest of the replies"
              : "Shows the rest of the replies",
          ),
        ]}
      >
        <Text
          textStyle="subheadline"
          weight="medium"
          modifiers={[
            padding({
              top: ROW_TOP,
              bottom: 8,
              leading: 16 + indent * INDENT,
              trailing: 16,
            }),
            ...ROW_FILL,
          ]}
        >
          {foldLabel(count, open)}
        </Text>
      </Button>
      <Background.Content>
        <Guides segments={guideSegments(indent, guides, false)} />
      </Background.Content>
    </Background>
  );
});
