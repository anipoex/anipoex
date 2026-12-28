import { Button, List, Section, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  padding,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { EmptyState } from "@/components/blocks/empty-state";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { GUTTER } from "@/components/native/constants";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { Icons } from "@/components/ui/icon";
import { SheetToastHost } from "@/components/ui/toast";
import { ListFooter } from "@/features/manga/components/list-footer";
import { RowsSkeleton } from "@/features/manga/components/rows-skeleton";
import { CommentItem, FoldItem } from "./components/comment-item";
import { ReplyField } from "./components/reply-field";
import { useThreadSheet } from "./hooks/use-thread-sheet";

const ROW = [
  listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
  listRowBackground("clear"),
  listRowSeparator("hidden"),
];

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
    close,
    dialog,
  } = useThreadSheet();

  return (
    <>
      <Host className="flex-1">
        <VStack alignment="leading" spacing={0}>
          {/* 10: the grabber's room, as the source list leaves it. */}
          <VStack modifiers={[padding({ top: 10 })]}>
            <SheetHeader
              title={title}
              subtitle={subtitle}
              actions={[
                ...actions,
                { icon: Icons.close, label: "Close", onPress: close },
              ]}
            />
          </VStack>

          <ZStack alignment="bottom">
            <List
              modifiers={[
                listStyle("plain"),
                scrollContentBackground("hidden"),
              ]}
            >
              <Section>
                {post && (
                  <VStack modifiers={ROW}>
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
                  </VStack>
                )}
                {(comments.canJump || comments.fromStart) && (
                  <Button
                    label={
                      comments.canJump ? "Jump to latest" : "Back to the start"
                    }
                    onPress={comments.fromStart ?? comments.jumpToLatest}
                    modifiers={[
                      ...ROW,
                      buttonStyle("borderless"),
                      padding({ horizontal: 16, vertical: 8 }),
                    ]}
                  />
                )}
              </Section>
              <Section>
                {comments.failed ? (
                  <EmptyState
                    title="Couldn't load comments"
                    description="AniList didn't answer. Check your connection and try again."
                    actions={[{ label: "Try again", onPress: comments.retry }]}
                  />
                ) : comments.loading ? (
                  <VStack modifiers={ROW}>
                    <RowsSkeleton
                      label={post ? "Loading comments" : "Loading thread"}
                      post={!post}
                    />
                  </VStack>
                ) : comments.complete && comments.rows.length === 0 ? (
                  <EmptyState
                    title="No comments yet"
                    description="Nobody has commented on this thread."
                  />
                ) : (
                  <List.ForEach
                    data={comments.rows}
                    keyExtractor={(row) => String(row.id)}
                    modifiers={ROW}
                  >
                    {({ item: row }) =>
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
                  </List.ForEach>
                )}
              </Section>
              {comments.rows.length > 0 && (
                <Section
                  modifiers={[
                    listRowBackground("clear"),
                    listRowSeparator("hidden"),
                  ]}
                >
                  <ListFooter
                    key={String(comments.busy)}
                    loadingMore={comments.busy}
                    moreFailed={comments.moreFailed}
                    ended={comments.ended}
                    failedText="Couldn't load more comments"
                    endText="No more comments"
                    paused={comments.paused}
                    onLoadMore={comments.loadMore}
                  />
                </Section>
              )}
            </List>
            {comments.fresh && (
              <Button
                label={comments.fresh}
                onPress={comments.seeFresh}
                modifiers={[
                  buttonStyle("borderedProminent"),
                  buttonBorderShape("capsule"),
                  padding({ bottom: GUTTER }),
                ]}
              />
            )}
          </ZStack>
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
        </VStack>
      </Host>
      <SheetToastHost />
      <Dialog {...dialog} />
    </>
  );
}
