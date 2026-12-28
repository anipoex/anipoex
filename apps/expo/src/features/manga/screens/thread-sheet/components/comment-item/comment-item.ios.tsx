import {
  Background,
  Button,
  HStack,
  Rectangle,
  // biome-ignore lint/style/noRestrictedImports: spans must be @expo/ui's Text
  Text as Span,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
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
import { deleting$ } from "../../state/deleting";
import { commentMenu, writeAccess } from "../../utils/comment-menu";
import { foldLabel } from "../../utils/fold";
import { guideSegments, type Segment } from "../../utils/guides";
import { ThreadText } from "../thread-text";
import type { CommentItemProps, FoldItemProps } from "./comment-item";

// A 28pt tap target, as on web, that also spaces the actions from the text.
const ACTION = [padding({ vertical: 5 }), contentShape(shapes.rectangle())];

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
  actions,
  me,
  locked,
}: CommentItemProps) {
  const blocks = blocksOf(node.comment);
  const spoiler = hasSpoiler(blocks);
  const access = writeAccess(node, actions, me, locked);
  const deleting = useValue(() => !!deleting$[node.id].get());
  const primary = useThemeColor("primary");
  const meta = `${replyTo ? ` · @${replyTo}` : ""} · ${timeAgo(node.createdAt).short}`;
  return (
    <ContextMenu
      items={commentMenu(node, revealed, actions, access)}
      disabled={deleting}
    >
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
              {/* Keyed on the meta: SwiftUI's Text misses a span changed in place. */}
              <Text
                key={meta}
                textStyle="subheadline"
                modifiers={[lineLimit(1)]}
              >
                <Span>{node.user.name}</Span>
                <Span modifiers={[foregroundStyle("secondary")]}>{meta}</Span>
              </Text>
              <ThreadText blocks={blocks} revealed={revealed} />
            </VStack>
            {deleting ? (
              <Text
                textStyle="footnote"
                modifiers={[foregroundStyle("secondary")]}
              >
                Deleting…
              </Text>
            ) : (
              <HStack spacing={12}>
                {actions && (
                  <Button
                    onPress={() => actions.like(node)}
                    modifiers={[
                      buttonStyle("plain"),
                      accessibilityLabel("Like"),
                      accessibilityValue(
                        `${node.likeCount} ${node.likeCount === 1 ? "like" : "likes"}`,
                      ),
                      ...(node.isLiked
                        ? [accessibilityAddTraits(["isSelected"])]
                        : []),
                    ]}
                  >
                    <HStack spacing={4} modifiers={ACTION}>
                      <Icon
                        name={
                          node.isLiked ? "hand.thumbsup.fill" : Icons.thumbUp
                        }
                        size={13}
                        color={node.isLiked ? primary : undefined}
                      />
                      <Text
                        textStyle="footnote"
                        weight="medium"
                        modifiers={
                          node.isLiked ? [foregroundStyle(primary)] : undefined
                        }
                      >
                        {node.likeCount > 0 ? String(node.likeCount) : "Like"}
                      </Text>
                    </HStack>
                  </Button>
                )}
                {access.canReply && actions && (
                  <Button
                    onPress={() => actions.reply(node)}
                    modifiers={[
                      buttonStyle("plain"),
                      accessibilityLabel(`Reply to ${node.user.name}`),
                    ]}
                  >
                    <Text
                      textStyle="footnote"
                      weight="medium"
                      modifiers={ACTION}
                    >
                      Reply
                    </Text>
                  </Button>
                )}
                {!actions && node.likeCount > 0 && (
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
            )}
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
