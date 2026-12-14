import {
  Button,
  HStack,
  List,
  Section,
  Spacer,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  frame,
  labelStyle,
  lineLimit,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listStyle,
  padding,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { SheetToastHost } from "@/components/ui/toast";
import { ListFooter } from "@/features/manga/components/list-footer";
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
  const { thread, title, post, comments, writing, notice, close } =
    useThreadSheet();
  const replies = thread?.replyCount ?? 0;

  return (
    <>
      <Host className="flex-1">
        <VStack alignment="leading" spacing={0}>
          {/* 10: the grabber's room, as the source list leaves it. */}
          <HStack
            alignment="top"
            spacing={12}
            modifiers={[
              padding({ top: 10 + GUTTER, horizontal: GUTTER, bottom: 8 }),
            ]}
          >
            <VStack alignment="leading" spacing={2}>
              <Text
                textStyle="title3"
                weight="semibold"
                modifiers={[lineLimit(2), accessibilityAddTraits(["isHeader"])]}
              >
                {title}
              </Text>
              <Text
                textStyle="subheadline"
                modifiers={[foregroundStyle("secondary")]}
              >
                {`${replies} ${replies === 1 ? "comment" : "comments"}`}
              </Text>
            </VStack>
            <Spacer />
            {writing.signedIn && thread && (
              <Button
                onPress={() => void writing.toggleSubscribed()}
                modifiers={[
                  buttonStyle("glass"),
                  buttonBorderShape("circle"),
                  labelStyle("iconOnly"),
                  foregroundStyle(writing.subscribed ? "primary" : "secondary"),
                  accessibilityLabel("Subscribe"),
                  accessibilityValue(writing.subscribed ? "On" : "Off"),
                ]}
              >
                <Icon
                  name={writing.subscribed ? Icons.subscribed : Icons.subscribe}
                  color="inherit"
                  modifiers={[frame({ width: 20, height: 20 })]}
                />
              </Button>
            )}
            <Button
              onPress={close}
              modifiers={[
                buttonStyle("glass"),
                buttonBorderShape("circle"),
                labelStyle("iconOnly"),
                foregroundStyle("secondary"),
                accessibilityLabel("Close"),
              ]}
            >
              <Icon
                name={Icons.close}
                color="inherit"
                modifiers={[frame({ width: 20, height: 20 })]}
              />
            </Button>
          </HStack>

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
                  <LoadingState />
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
                <Section modifiers={[listRowBackground("clear")]}>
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
            notice={notice}
          />
        </VStack>
      </Host>
      <SheetToastHost />
    </>
  );
}
