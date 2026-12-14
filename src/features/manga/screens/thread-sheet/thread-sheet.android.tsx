import {
  Box,
  Column,
  FilledTonalButton,
  IconToggleButton,
  LazyColumn,
  Row,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  align,
  background,
  clip,
  fillMaxSize,
  fillMaxWidth,
  padding,
  Shapes,
  semantics,
  size,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { heading } from "@/components/native/jetpack-compose/heading";
import { nestedScrollInteropConnection } from "@/components/native/jetpack-compose/nested-scroll-interop-connection";
import { Text } from "@/components/native/jetpack-compose/text";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { ListFooter } from "@/features/manga/components/list-footer";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { CommentItem, FoldItem } from "./components/comment-item";
import { ReplyField } from "./components/reply-field";
import { useSheetFoot } from "./hooks/use-sheet-foot";
import { useThreadSheet } from "./hooks/use-thread-sheet";

/** A thread as a sheet over the detail: its post, then its comments as a tree. */
export function ThreadSheet() {
  const { thread, title, post, comments, writing, notice } = useThreadSheet();
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const replies = thread?.replyCount ?? 0;
  const { hidden, sheet, measure } = useSheetFoot();

  return (
    <View
      ref={sheet}
      onLayout={measure}
      className="flex-1"
      style={{ paddingBottom: hidden }}
    >
      {/* Two Hosts, as the source list: the sheet drags from the header,
          while the list's Host hands it only the scroll the list leaves. */}
      <Host matchContents={{ vertical: true }}>
        <Column modifiers={[padding(insets.left, 0, insets.right, 8)]}>
          {/* M3's drag handle, as the other sheets draw it. */}
          <Box
            modifiers={[
              align("centerHorizontally"),
              padding(0, 22, 0, 22),
              size(32, 4),
              clip(Shapes.RoundedCorner(2)),
              background(m3.onSurfaceVariant),
            ]}
          />
          <Row
            verticalAlignment="top"
            modifiers={[padding(GUTTER, 0, GUTTER - 8, 0)]}
          >
            <Column
              verticalArrangement={{ spacedBy: 2 }}
              modifiers={[weight(1)]}
            >
              <Text
                style={{ typography: "titleLarge" }}
                maxLines={2}
                overflow="ellipsis"
                modifiers={[heading()]}
              >
                {title}
              </Text>
              <Text
                style={{ typography: "bodyMedium" }}
                color={m3.onSurfaceVariant}
              >
                {`${replies} ${replies === 1 ? "comment" : "comments"}`}
              </Text>
            </Column>
            {writing.signedIn && thread ? (
              <IconToggleButton
                checked={writing.subscribed}
                onCheckedChange={() => void writing.toggleSubscribed()}
                modifiers={[semantics({ contentDescription: "Subscribe" })]}
              >
                <Icon
                  name={writing.subscribed ? Icons.subscribed : Icons.subscribe}
                  color="inherit"
                />
              </IconToggleButton>
            ) : null}
          </Row>
        </Column>
      </Host>
      <Host className="flex-1">
        <Box modifiers={[fillMaxSize(), nestedScrollInteropConnection()]}>
          <LazyColumn
            modifiers={[fillMaxWidth()]}
            contentPadding={{
              start: insets.left,
              end: insets.right,
              bottom: GUTTER,
            }}
          >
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
              <TextButton
                onClick={comments.fromStart ?? comments.jumpToLatest}
                modifiers={[padding(GUTTER - 12, 0, 0, 0)]}
              >
                <Text style={{ typography: "labelLarge" }}>
                  {comments.canJump ? "Jump to latest" : "Back to the start"}
                </Text>
              </TextButton>
            )}
            {comments.failed ? (
              <EmptyState
                title="Couldn't load comments"
                description="AniList didn't answer. Check your connection and try again."
                actions={[{ label: "Try again", onPress: comments.retry }]}
              />
            ) : comments.loading ? (
              <LoadingState />
            ) : (
              comments.complete &&
              comments.rows.length === 0 && (
                <EmptyState
                  title="No comments yet"
                  description="Nobody has commented on this thread."
                />
              )
            )}
            <LazyColumn.Items
              data={comments.rows}
              keyExtractor={(row) => String(row.id)}
              overscanCount={3}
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
            </LazyColumn.Items>
            {comments.rows.length > 0 && (
              <Box key={String(comments.busy)} modifiers={[fillMaxWidth()]}>
                <ListFooter
                  loadingMore={comments.busy}
                  moreFailed={comments.moreFailed}
                  ended={comments.ended}
                  failedText="Couldn't load more comments"
                  endText="No more comments"
                  paused={comments.paused}
                  onLoadMore={comments.loadMore}
                />
              </Box>
            )}
          </LazyColumn>
          {comments.fresh && (
            <FilledTonalButton
              onClick={comments.seeFresh}
              modifiers={[align("bottomCenter"), padding(0, 0, 0, GUTTER)]}
            >
              <Text style={{ typography: "labelLarge" }}>{comments.fresh}</Text>
            </FilledTonalButton>
          )}
        </Box>
      </Host>
      <Host matchContents={{ vertical: true }}>
        <ReplyField
          target={writing.target}
          status={writing.status}
          online={writing.online}
          focusKey={writing.focusKey}
          onSend={writing.send}
          onCancel={writing.cancel}
          notice={notice}
        />
      </Host>
    </View>
  );
}
