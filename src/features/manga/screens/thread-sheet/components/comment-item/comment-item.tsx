import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { memo } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Icon, Icons } from "@/components/ui/icon";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import {
  blocksOf,
  commentSpoken,
  hasSpoiler,
} from "@/features/manga/utils/threads";
import { timeAgo } from "@/utils/time-ago";
import { INDENT, ROW_TOP } from "../../constants";
import { foldLabel } from "../../utils/fold";
import { guideSegments, type Segment } from "../../utils/guides";
import { ThreadText } from "../thread-text";

export interface CommentItemProps {
  node: ThreadNode;
  indent: number;
  /** Per level left of the row, "1" where its line runs on below. */
  guides: string;
  /** Replies follow, one indent in. */
  opens: boolean;
  /** Who it answers, shown when the indent can't. */
  replyTo?: string;
  /** Who it answers, for screen readers. */
  parent?: string;
  revealed: boolean;
  onToggleSpoilers: (commentId: number) => void;
}

export interface FoldItemProps {
  rootId: number;
  /** Replies it hides. */
  count: number;
  onUnfold: (rootId: number, count: number) => void;
}

function Guides({ segments }: { segments: Segment[] }) {
  return segments.map((segment, i) => (
    <View
      // biome-ignore lint/suspicious/noArrayIndexKey: a row's segments never move.
      key={i}
      aria-hidden
      className="bg-border absolute"
      style={{
        left: segment.x,
        top: segment.y,
        width: segment.width,
        ...(segment.height === "fill"
          ? { bottom: 0 }
          : { height: segment.height }),
      }}
    />
  ));
}

/** A comment or reply as an article; its thread lines are its own. */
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
  return (
    <View
      role="article"
      aria-label={commentSpoken(node, parent, revealed)}
      className="relative px-4"
    >
      <View className="absolute inset-y-0 start-4">
        <Guides segments={guideSegments(indent, guides, opens)} />
      </View>
      <View
        className="flex-row gap-2 pb-2"
        style={{ paddingTop: ROW_TOP, paddingLeft: indent * INDENT }}
      >
        <Avatar
          src={node.user.avatar}
          name={node.user.name}
          size={indent === 0 ? "sm" : "xs"}
        />
        <View className="min-w-0 flex-1 gap-1">
          <Typography type="body-sm" numberOfLines={1}>
            <Typography type="body-sm" weight="semibold">
              {node.user.name}
            </Typography>
            <Typography type="body-sm" muted>
              {replyTo ? ` · @${replyTo}` : ""} · {timeAgo(node.createdAt)}
            </Typography>
          </Typography>
          <ThreadText blocks={blocks} revealed={revealed} />
          <View className="flex-row items-center gap-3">
            {node.likeCount > 0 && (
              <View className="flex-row items-center gap-1" aria-hidden>
                <Icon name={Icons.thumbUp} size={14} muted />
                <Typography type="body-xs" muted>
                  {node.likeCount}
                </Typography>
              </View>
            )}
            {node.siteUrl && (
              <a
                href={node.siteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                <Typography type="body-xs" muted>
                  Open on AniList
                </Typography>
              </a>
            )}
            {hasSpoiler(blocks) && (
              <Button
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => onToggleSpoilers(node.id)}
              >
                {revealed ? "Hide spoiler" : "Show spoiler"}
              </Button>
            )}
          </View>
        </View>
      </View>
    </View>
  );
});

/** "View N more replies": unfolds the rest of a comment's tree. */
export const FoldItem = memo(function FoldItem({
  rootId,
  count,
  onUnfold,
}: FoldItemProps) {
  return (
    <View className="relative px-4">
      <View className="absolute inset-y-0 start-4">
        <Guides segments={guideSegments(1, "0", false)} />
      </View>
      <View
        style={{ paddingLeft: INDENT, paddingTop: ROW_TOP }}
        className="pb-2"
      >
        <Button
          variant="link"
          size="sm"
          className="h-auto self-start p-0"
          aria-expanded={false}
          onClick={() => onUnfold(rootId, count)}
        >
          {foldLabel(count)}
        </Button>
      </View>
    </View>
  );
});
