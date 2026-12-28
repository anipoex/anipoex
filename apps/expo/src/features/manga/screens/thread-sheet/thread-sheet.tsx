import { Button } from "panelui-web/button";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { SheetHeader } from "@/components/blocks/sheet-header";
import {
  LegendList,
  type LegendListRef,
} from "@/components/layout/legend-list";
import { BottomSheet, SHEET_CLOSE_MS } from "@/components/ui/bottom-sheet";
import { Dialog } from "@/components/ui/dialog";
import { Icon, Icons } from "@/components/ui/icon";
import { ListFooter } from "@/features/manga/components/list-footer";
import { RowsSkeleton } from "@/features/manga/components/rows-skeleton";
import { CommentItem, FoldItem } from "./components/comment-item";
import { ReplyField } from "./components/reply-field";
import { useThreadSheet } from "./hooks/use-thread-sheet";

/** A thread as a sheet over the detail: its post, then its comments as a tree. */
export function ThreadSheet() {
  const {
    title,
    subtitle,
    actions,
    post,
    comments,
    writing,
    notice,
    close: goBack,
    guard,
    dialog,
  } = useThreadSheet();
  const [open, setOpen] = useState(false);
  const list = useRef<LegendListRef>(null);

  useEffect(() => {
    setOpen(true);
  }, []);

  const close = guard(() => {
    // A second dismiss while it closes would go back twice.
    if (!open) return;
    setOpen(false);
    // shortcut: the sheet has no close-end event; leave once it's down.
    setTimeout(goBack, SHEET_CLOSE_MS);
  });

  return (
    <BottomSheet
      isPresented={open}
      onDismiss={close}
      snapPoints={["full"]}
      snapPointsDirection="bottom"
    >
      <View className="flex-1">
        <SheetHeader title={title} subtitle={subtitle} actions={actions} />
        <LegendList
          ref={list}
          contentContainerClassName="pb-4"
          data={comments.rows}
          keyExtractor={(row) => String(row.id)}
          getItemType={(row) => row.kind}
          estimatedItemSize={96}
          extraData={comments.revealedKey}
          onEndReached={
            comments.moreFailed || comments.paused
              ? undefined
              : comments.loadMore
          }
          ListHeaderComponent={
            <>
              {post && (
                <CommentItem
                  node={post}
                  indent={0}
                  guides=""
                  opens={false}
                  revealed={comments.isRevealed(post.id)}
                  onToggleSpoilers={comments.toggleSpoilers}
                  actions={writing.actions}
                  me={writing.me}
                  locked={writing.locked}
                />
              )}
              {(comments.canJump || comments.fromStart) && (
                <Button
                  variant="link"
                  size="sm"
                  className="self-start px-4"
                  onClick={comments.fromStart ?? comments.jumpToLatest}
                >
                  {comments.canJump ? "Jump to latest" : "Back to the start"}
                </Button>
              )}
            </>
          }
          ListEmptyComponent={
            comments.failed ? (
              <EmptyState
                title="Couldn't load comments"
                description="AniList didn't answer. Check your connection and try again."
                actions={[{ label: "Try again", onPress: comments.retry }]}
              />
            ) : comments.loading ? (
              <RowsSkeleton
                label={post ? "Loading comments" : "Loading thread"}
                post={!post}
              />
            ) : comments.complete ? (
              <EmptyState
                title="No comments yet"
                description="Nobody has commented on this thread."
              />
            ) : null
          }
          renderItem={({ item: row }) =>
            row.kind === "more" ? (
              <FoldItem
                rootId={row.rootId}
                count={row.count}
                open={row.open}
                indent={row.indent}
                guides={row.guides.map(Number).join("")}
                onToggle={comments.toggleFold}
              />
            ) : (
              <CommentItem
                node={row.node}
                indent={row.indent}
                guides={row.guides.map(Number).join("")}
                opens={row.opens}
                replyTo={row.replyTo}
                parent={row.parent}
                revealed={comments.isRevealed(row.id)}
                onToggleSpoilers={comments.toggleSpoilers}
                actions={writing.actions}
                me={writing.me}
                locked={writing.locked}
              />
            )
          }
          ListFooterComponent={
            comments.rows.length > 0 ? (
              <ListFooter
                loadingMore={comments.busy}
                moreFailed={comments.moreFailed}
                ended={comments.ended}
                failedText="Couldn't load more comments"
                endText="No more comments"
                paused={comments.paused}
                onLoadMore={comments.loadMore}
              />
            ) : null
          }
        />
        {comments.fresh && (
          <View
            pointerEvents="box-none"
            className="absolute inset-x-0 bottom-4 items-center"
          >
            <Button
              size="sm"
              className="rounded-full shadow-md"
              onClick={() => {
                comments.seeFresh();
                void list.current?.scrollToEnd({ animated: true });
              }}
            >
              <Icon name={Icons.moveDown} size={16} />
              {comments.fresh}
            </Button>
          </View>
        )}
        <ReplyField
          target={writing.target}
          status={writing.status}
          online={writing.online}
          focusKey={writing.focusKey}
          onSend={writing.send}
          onCancel={writing.cancel}
          onDrafted={writing.setDrafted}
          notice={notice}
        />
      </View>
      <Dialog {...dialog} />
    </BottomSheet>
  );
}
