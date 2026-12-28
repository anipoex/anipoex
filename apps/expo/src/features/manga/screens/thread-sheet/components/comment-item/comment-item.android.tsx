import {
  Box,
  Column,
  Row,
  // biome-ignore lint/style/noRestrictedImports: a span takes its own style, which the house Text sets
  Text as Span,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  background,
  combinedClickable,
  fillMaxHeight,
  fillMaxWidth,
  matchParentSize,
  padding,
  semantics,
  size,
  weight,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { memo, type ReactNode } from "react";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { role } from "@/components/native/jetpack-compose/role";
import { stateDescription } from "@/components/native/jetpack-compose/state-description";
import { Text } from "@/components/native/jetpack-compose/text";
import { Avatar } from "@/components/ui/avatar";
import { Icon, Icons } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import {
  blocksOf,
  commentSpoken,
  hasSpoiler,
} from "@/features/manga/utils/threads";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { timeAgo } from "@/utils/time-ago";
import { INDENT, ROW_TOP } from "../../constants";
import { deleting$ } from "../../state/deleting";
import { commentMenu, writeAccess } from "../../utils/comment-menu";
import { foldLabel } from "../../utils/fold";
import { guideSegments, type Segment } from "../../utils/guides";
import { ThreadText } from "../thread-text";
import type { CommentItemProps, FoldItemProps } from "./comment-item";

const START = 16;

/** The row's lines, sized to the row by `matchParentSize`. */
function Guides({ segments }: { segments: Segment[] }) {
  const m3 = useThemeM3Colors();
  return (
    <Box modifiers={[matchParentSize(), padding(START, 0, 0, 0)]}>
      {segments.map((segment, i) => (
        <Box
          // biome-ignore lint/suspicious/noArrayIndexKey: a row's segments never move.
          key={i}
          modifiers={[
            padding(segment.x, segment.y, 0, 0),
            ...(segment.height === "fill"
              ? [width(segment.width), fillMaxHeight()]
              : [size(segment.width, segment.height)]),
            background(m3.outlineVariant),
          ]}
        />
      ))}
    </Box>
  );
}

/** The menu's trigger: a long press opens it, as does a tap. */
function Pressed({
  label,
  onPress,
  onLongPress,
  children,
}: {
  label: string;
  onPress?: () => void;
  onLongPress?: () => void;
  children: ReactNode;
}) {
  return (
    <Row
      horizontalArrangement={{ spacedBy: 8 }}
      modifiers={[
        fillMaxWidth(),
        combinedClickable({ onClick: onPress, onLongClick: onLongPress }),
        semantics({ contentDescription: label }),
      ]}
    >
      {children}
    </Row>
  );
}

/** A comment or reply of the thread's `LazyColumn`, one TalkBack item. */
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
  const m3 = useThemeM3Colors();
  const deleting = useValue(() => !!deleting$[node.id].get());
  const blocks = blocksOf(node.comment);
  const spoiler = hasSpoiler(blocks);
  const access = writeAccess(node, actions, me, locked);
  const likes = `${node.likeCount} ${node.likeCount === 1 ? "like" : "likes"}`;
  return (
    <Box modifiers={[fillMaxWidth()]}>
      <Guides segments={guideSegments(indent, guides, opens)} />
      <Column modifiers={[padding(START + indent * INDENT, ROW_TOP, START, 8)]}>
        <ContextMenu
          items={commentMenu(node, revealed, actions, access)}
          disabled={deleting}
        >
          <Pressed label={commentSpoken(node, parent, revealed)}>
            <Box modifiers={[clearAndSetSemantics()]}>
              <Avatar
                src={node.user.avatar}
                name={node.user.name}
                size={indent === 0 ? "sm" : "xs"}
              />
            </Box>
            <Column
              verticalArrangement={{ spacedBy: 4 }}
              modifiers={[weight(1), clearAndSetSemantics()]}
            >
              <Text
                style={{ typography: "labelLarge" }}
                maxLines={1}
                overflow="ellipsis"
              >
                <Span>{node.user.name}</Span>
                <Span color={m3.onSurfaceVariant}>
                  {`${replyTo ? ` · @${replyTo}` : ""} · ${timeAgo(node.createdAt).short}`}
                </Span>
              </Text>
              <ThreadText blocks={blocks} revealed={revealed} />
            </Column>
          </Pressed>
        </ContextMenu>
        {deleting ? (
          <Text
            style={{ typography: "bodySmall" }}
            color={m3.onSurfaceVariant}
            modifiers={[padding(indent === 0 ? 40 : 32, 12, 0, 12)]}
          >
            Deleting…
          </Text>
        ) : (
          (node.likeCount > 0 || spoiler || actions) && (
            // Out of the row's click, so the button stays its own TalkBack item.
            <Row
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 12 }}
              modifiers={[padding(indent === 0 ? 40 : 32, 0, 0, 0)]}
            >
              {actions && (
                <TextButton
                  onClick={() => actions.like(node)}
                  modifiers={[
                    role("button"),
                    stateDescription(node.isLiked ? "Liked" : "Not liked"),
                    semantics({ contentDescription: `Like, ${likes}` }),
                  ]}
                >
                  <Row
                    verticalAlignment="center"
                    horizontalArrangement={{ spacedBy: 4 }}
                    modifiers={[clearAndSetSemantics()]}
                  >
                    <Icon
                      name={Icons.thumbUp}
                      size={16}
                      color={node.isLiked ? m3.primary : m3.onSurfaceVariant}
                    />
                    <Text
                      style={{ typography: "labelLarge" }}
                      color={node.isLiked ? m3.primary : m3.onSurfaceVariant}
                    >
                      {node.likeCount > 0 ? String(node.likeCount) : "Like"}
                    </Text>
                  </Row>
                </TextButton>
              )}
              {actions && access.canReply && (
                <TextButton
                  onClick={() => actions.reply(node)}
                  modifiers={[
                    semantics({
                      contentDescription: `Reply to ${node.user.name}`,
                    }),
                  ]}
                >
                  <Text
                    style={{ typography: "labelLarge" }}
                    color={m3.onSurfaceVariant}
                    modifiers={[clearAndSetSemantics()]}
                  >
                    Reply
                  </Text>
                </TextButton>
              )}
              {!actions && node.likeCount > 0 && (
                <Row
                  verticalAlignment="center"
                  horizontalArrangement={{ spacedBy: 4 }}
                  modifiers={[clearAndSetSemantics()]}
                >
                  <Icon
                    name={Icons.thumbUp}
                    size={14}
                    color={m3.onSurfaceVariant}
                  />
                  <Text
                    style={{ typography: "bodySmall" }}
                    color={m3.onSurfaceVariant}
                  >
                    {String(node.likeCount)}
                  </Text>
                </Row>
              )}
              {spoiler && (
                <TextButton onClick={() => onToggleSpoilers(node.id)}>
                  <Text style={{ typography: "labelLarge" }}>
                    {revealed ? "Hide spoiler" : "Show spoiler"}
                  </Text>
                </TextButton>
              )}
            </Row>
          )
        )}
      </Column>
    </Box>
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
    <Box modifiers={[fillMaxWidth()]}>
      <Guides segments={guideSegments(indent, guides, false)} />
      <Row
        modifiers={[
          padding(START + indent * INDENT - 12, ROW_TOP - 10, START, 0),
        ]}
      >
        <TextButton
          onClick={() => onToggle(rootId, count)}
          modifiers={[
            role("button"),
            stateDescription(open ? "Expanded" : "Collapsed"),
          ]}
        >
          <Text style={{ typography: "labelLarge" }}>
            {foldLabel(count, open)}
          </Text>
        </TextButton>
      </Row>
    </Box>
  );
});
