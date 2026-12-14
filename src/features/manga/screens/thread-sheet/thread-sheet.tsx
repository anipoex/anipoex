import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import {
  LegendList,
  type LegendListRef,
} from "@/components/layout/legend-list";
import { BottomSheet, SHEET_CLOSE_MS } from "@/components/ui/bottom-sheet";
import { Icon, Icons } from "@/components/ui/icon";
import { ListFooter } from "@/features/manga/components/list-footer";
import { CommentItem, FoldItem } from "./components/comment-item";
import { ReplyField } from "./components/reply-field";
import { useThreadSheet } from "./hooks/use-thread-sheet";

/** A thread as a sheet over the detail: its post, then its comments as a tree. */
export function ThreadSheet() {
  const {
    thread,
    title,
    post,
    comments,
    writing,
    notice,
    close: leave,
  } = useThreadSheet();
  const [open, setOpen] = useState(false);
  // Writing takes the whole height: the drawer has no detents to drag.
  const [expanded, setExpanded] = useState(false);
  const list = useRef<LegendListRef>(null);
  const replies = thread?.replyCount ?? 0;

  useEffect(() => {
    setOpen(true);
  }, []);

  const close = () => {
    // A second dismiss while it closes would go back twice.
    if (!open) return;
    setOpen(false);
    // shortcut: the sheet has no close-end event; leave once it's down.
    setTimeout(leave, SHEET_CLOSE_MS);
  };

  return (
    <BottomSheet
      isPresented={open}
      onDismiss={close}
      snapPoints={["half", "full"]}
      snapPointsDirection="bottom"
      expanded={expanded}
    >
      <View className="flex-1">
        <View className="flex-row items-start gap-2 p-4">
          <Sheet.Header className="min-w-0 flex-1 p-0">
            <Sheet.Title>{title}</Sheet.Title>
            <Sheet.Description>
              {`${replies} ${replies === 1 ? "comment" : "comments"}`}
            </Sheet.Description>
          </Sheet.Header>
          {writing.signedIn && thread && (
            <Button
              variant={writing.subscribed ? "secondary" : "ghost"}
              size="icon"
              shape="pill"
              aria-label="Subscribe"
              aria-pressed={writing.subscribed}
              title={writing.subscribed ? "Subscribed" : "Subscribe"}
              onClick={() => void writing.toggleSubscribed()}
            >
              <Icon
                name={writing.subscribed ? Icons.subscribed : Icons.subscribe}
              />
            </Button>
          )}
        </View>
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
              <LoadingState />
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
          notice={notice}
          onFocus={() => setExpanded(true)}
        />
      </View>
    </BottomSheet>
  );
}
