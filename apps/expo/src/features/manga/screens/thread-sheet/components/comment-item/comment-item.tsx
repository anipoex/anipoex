import { useValue } from "@legendapp/state/react";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { type MouseEvent, memo } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Icon, Icons } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import {
  blocksOf,
  commentSpoken,
  hasSpoiler,
} from "@/features/manga/utils/threads";
import { timeAgo } from "@/utils/time-ago";
import { INDENT, ROW_TOP } from "../../constants";
import { deleting$ } from "../../state/deleting";
import { commentMenu, writeAccess } from "../../utils/comment-menu";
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
  /** What a signed-in viewer can do; none signed out. */
  actions?: CommentActions;
  /** The viewer's id: their own comments take Edit and Delete. */
  me?: number;
  /** The thread takes no replies. */
  locked: boolean;
}

/** A comment's writes; the same objects every render, for memo rows. */
export interface CommentActions {
  reply: (node: ThreadNode) => void;
  like: (node: ThreadNode) => void;
  edit: (node: ThreadNode) => void;
  remove: (node: ThreadNode) => void;
}

export interface FoldItemProps {
  rootId: number;
  /** Replies it hides, or hid. */
  count: number;
  /** Unfolded: it folds them back. */
  open: boolean;
  indent: number;
  /** As a comment's: "1" per level whose line runs on below. */
  guides: string;
  onToggle: (rootId: number, count: number) => void;
}

const keepLinkMenu = (event: MouseEvent<HTMLDivElement>) => {
  if ((event.target as Element).closest("a, img")) event.stopPropagation();
};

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

/** A comment or reply as an article with a context menu; its thread lines are its own. */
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
  const access = writeAccess(node, actions, me, locked);
  const deleting = useValue(() => !!deleting$[node.id].get());
  return (
    <ContextMenu
      items={commentMenu(node, revealed, actions, access)}
      disabled={deleting}
    >
      <article
        aria-label={commentSpoken(node, parent, revealed)}
        aria-busy={deleting || undefined}
        className="relative px-4"
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: links and images keep the browser's menu. */}
        <div className="contents" onContextMenu={keepLinkMenu}>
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
                  {replyTo ? ` · @${replyTo}` : ""} ·{" "}
                  {timeAgo(node.createdAt).short}
                </Typography>
              </Typography>
              <ThreadText blocks={blocks} revealed={revealed} />
              {deleting ? (
                <Typography type="body-xs" muted className="py-1.5">
                  Deleting…
                </Typography>
              ) : (
                <View className="flex-row items-center gap-3">
                  {actions ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "-ms-2 h-7 gap-1 px-2",
                        node.isLiked && "text-primary",
                      )}
                      aria-pressed={node.isLiked}
                      aria-label={`Like, ${node.likeCount} ${node.likeCount === 1 ? "like" : "likes"}`}
                      onClick={() => actions.like(node)}
                    >
                      <Icon name={Icons.thumbUp} size={14} color="inherit" />
                      {node.likeCount > 0 && node.likeCount}
                    </Button>
                  ) : (
                    node.likeCount > 0 && (
                      <View className="flex-row items-center gap-1" aria-hidden>
                        <Icon name={Icons.thumbUp} size={14} muted />
                        <Typography type="body-xs" muted>
                          {node.likeCount}
                        </Typography>
                      </View>
                    )
                  )}
                  {actions && access.canReply && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 gap-1 px-2"
                      aria-label={`Reply to ${node.user.name}`}
                      onClick={() => actions.reply(node)}
                    >
                      <Icon name={Icons.reply} size={14} color="inherit" />
                      Reply
                    </Button>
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
              )}
            </View>
          </View>
        </div>
      </article>
    </ContextMenu>
  );
});

/** "View N more replies", then "Hide replies": folds a comment's tree. */
export const FoldItem = memo(function FoldItem({
  rootId,
  count,
  open,
  indent,
  guides,
  onToggle,
}: FoldItemProps) {
  return (
    <View className="relative px-4">
      <View className="absolute inset-y-0 start-4">
        <Guides segments={guideSegments(indent, guides, false)} />
      </View>
      <View
        style={{ paddingLeft: indent * INDENT, paddingTop: ROW_TOP }}
        className="pb-2"
      >
        <Button
          variant="link"
          size="sm"
          className="h-auto self-start p-0"
          aria-expanded={open}
          onClick={() => onToggle(rootId, count)}
        >
          {foldLabel(count, open)}
        </Button>
      </View>
    </View>
  );
});
