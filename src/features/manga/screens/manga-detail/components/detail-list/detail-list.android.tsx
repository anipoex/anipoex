import {
  Box,
  Column,
  LazyColumn,
  PullToRefreshBox,
  Row,
  Shape,
  Surface,
} from "@expo/ui/jetpack-compose";
import {
  background,
  fillMaxSize,
  fillMaxWidth,
  height,
  offset,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { Computed, useObservable } from "@legendapp/state/react";
import { cn } from "panelui-native/utils/cn";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import { SEGMENTED_GAP } from "@/components/native/jetpack-compose/segmented-list-item";
import { Host } from "@/components/ui/host";
import { ListFooter } from "@/features/manga/components/list-footer";
import { RowsSkeleton } from "@/features/manga/components/rows-skeleton";
import { useSetHeaderScrolled } from "@/hooks/use-header-scroll";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useDetailTab } from "../../hooks/use-detail-tab";
import { ChapterItem } from "../chapter-item";
import { Community } from "../community";
import { ContinueButton } from "../continue-button";
import { DetailHeader } from "../detail-header";
import { Hero } from "../hero";
import { ReviewItem } from "../review-item";
import { SourcePicker } from "../source-picker";
import type { DetailListProps } from "./detail-list";
import { DiscussionsHeader } from "./discussions-header";
import { HiddenSequels } from "./hidden-sequels";
import { useDownloadTarget } from "./hooks/use-download-target";
import { useReviews } from "./hooks/use-reviews";
import { useThreads } from "./hooks/use-threads";
import { ReviewsState } from "./reviews-state";
import { SeasonGroup } from "./season-group";
import { TabSwitch } from "./tab-switch";
import { ThreadItem } from "./thread-item";

const SHEET = Shape.RoundedCorner({
  cornerRadii: { topStart: 28, topEnd: 28 },
});
const FAB_ROOM = GUTTER + 72;

/**
 * The header is transparent, so the hero starts at the top; each chapter is a
 * lazy item, one segment of a grouped list.
 */
export function DetailList({
  manga,
  chapters,
  earlier,
  next,
  total,
  loading,
  empty,
  continue$,
  onContinue,
  maxHeaderHeight,
  refreshing,
  onRefresh,
  community,
  className,
}: DetailListProps) {
  const m3 = useThemeM3Colors();
  const setHeaderScrolled = useSetHeaderScrolled();
  // The FAB is expanded at the top.
  const atTop$ = useObservable(true);
  const insets = useSafeAreaInsets();
  const start = GUTTER + insets.left;
  const end = GUTTER + insets.right;
  const sheet = m3.surfaceContainerLowest;
  const { downloadManga, downloadSource } = useDownloadTarget(manga);
  const [tab, setTab] = useDetailTab();
  const onChapters = tab === "chapters";
  const reviews = useReviews(manga.id, tab === "reviews");
  const onCommunity = tab === "community";
  const threads = useThreads(manga.id, onCommunity);
  const noThreads = threads.complete && threads.items.length === 0;

  return (
    <Host className={cn("flex-1", className)}>
      <Box contentAlignment="bottomEnd" modifiers={[fillMaxSize()]}>
        <PullToRefreshBox
          isRefreshing={refreshing}
          onRefresh={() => void onRefresh()}
          contentAlignment="topCenter"
          // Below the header, not under it.
          indicator={{ modifiers: [offset(0, maxHeaderHeight)] }}
          modifiers={[fillMaxSize()]}
        >
          <Box
            modifiers={[
              fillMaxSize(),
              pinnedScrollBehavior((scrolled) => {
                setHeaderScrolled(scrolled);
                atTop$.set(!scrolled);
              }),
            ]}
          >
            <LazyColumn modifiers={[fillMaxSize()]}>
              {/* Compose has no negative padding: the header is stacked over
                the hero and starts below the app bar, covering the art's
                last stretch. */}
              <Box modifiers={[fillMaxWidth()]}>
                <Hero manga={manga} maxHeaderHeight={maxHeaderHeight} />
                <Column modifiers={[padding(0, maxHeaderHeight, 0, 0)]}>
                  <DetailHeader
                    manga={manga}
                    continue$={continue$}
                    onContinue={onContinue}
                  />
                </Column>
              </Box>
              <TabSwitch total={total} tab={tab} onTab={setTab} />
              {onCommunity && (
                <Surface
                  color={sheet}
                  shape={SHEET}
                  modifiers={[fillMaxWidth()]}
                >
                  <Column modifiers={[padding(start, 20, end, 0)]}>
                    <Community mangaId={manga.id} {...community} />
                  </Column>
                </Surface>
              )}
              {onCommunity && (
                <Box
                  modifiers={[
                    fillMaxWidth(),
                    background(sheet),
                    padding(start, 0, end, 0),
                  ]}
                >
                  <DiscussionsHeader
                    mangaId={manga.id}
                    sortKey={threads.sortKey}
                    onSort={threads.setSort}
                    onNewThread={threads.newThread}
                  />
                </Box>
              )}
              {onCommunity && noThreads && (
                <Box modifiers={[fillMaxWidth(), background(sheet)]}>
                  <EmptyState
                    title="No discussions yet"
                    description="Nobody has started a thread for this manga."
                    actions={
                      threads.newThread && [
                        { label: "New thread", onPress: threads.newThread },
                      ]
                    }
                  />
                </Box>
              )}
              {onCommunity && (
                <LazyColumn.Items
                  data={threads.items}
                  keyExtractor={(thread) => String(thread.id)}
                >
                  {({ item, index }) => (
                    <Box
                      modifiers={[
                        background(sheet),
                        padding(start, index === 0 ? 0 : SEGMENTED_GAP, end, 0),
                        fillMaxWidth(),
                      ]}
                    >
                      <ThreadItem
                        thread={item}
                        mangaId={manga.id}
                        index={index}
                        last={index === threads.items.length - 1}
                      />
                    </Box>
                  )}
                </LazyColumn.Items>
              )}
              {onCommunity && !threads.complete && threads.busy && (
                <Box
                  modifiers={[
                    fillMaxWidth(),
                    background(sheet),
                    padding(start, 0, end, 0),
                  ]}
                >
                  <RowsSkeleton label="Loading discussions" />
                </Box>
              )}
              {onCommunity &&
                !noThreads &&
                (threads.complete || !threads.busy) && (
                  <Box
                    key={String(threads.busy)}
                    modifiers={[fillMaxWidth(), background(sheet)]}
                  >
                    <ListFooter
                      loadingMore={threads.busy}
                      moreFailed={threads.moreFailed}
                      ended={threads.ended}
                      failedText={
                        threads.items.length
                          ? "Couldn't load more discussions"
                          : "Couldn't load discussions"
                      }
                      endText="No more discussions"
                      paused={threads.paused}
                      onLoadMore={threads.loadMore}
                    />
                  </Box>
                )}
              {tab === "reviews" && (
                <Surface
                  color={sheet}
                  shape={SHEET}
                  modifiers={[fillMaxWidth()]}
                >
                  <Column modifiers={[padding(start, 20, end, 0)]}>
                    {reviews.items.length === 0 && (
                      <ReviewsState
                        mangaId={manga.id}
                        complete={reviews.complete}
                        {...community}
                      />
                    )}
                  </Column>
                </Surface>
              )}
              {tab === "reviews" && (
                <LazyColumn.Items
                  data={reviews.items}
                  keyExtractor={(review) => String(review.id)}
                >
                  {({ item, index }) => (
                    <Box
                      modifiers={[
                        background(sheet),
                        padding(start, index === 0 ? 0 : SEGMENTED_GAP, end, 0),
                        fillMaxWidth(),
                      ]}
                    >
                      <ReviewItem
                        review={item}
                        index={index}
                        last={index === reviews.items.length - 1}
                      />
                    </Box>
                  )}
                </LazyColumn.Items>
              )}
              {tab === "reviews" && reviews.items.length > 0 && (
                <Box
                  key={String(reviews.busy)}
                  modifiers={[fillMaxWidth(), background(sheet)]}
                >
                  <ListFooter
                    loadingMore={reviews.busy}
                    moreFailed={reviews.moreFailed}
                    ended={reviews.ended}
                    failedText="Couldn't load more reviews"
                    endText="No more reviews"
                    onLoadMore={reviews.loadMore}
                  />
                </Box>
              )}
              {onChapters && (
                <Surface
                  color={sheet}
                  shape={SHEET}
                  modifiers={[fillMaxWidth()]}
                >
                  {/* The switch above names the section and counts it. */}
                  <Row
                    horizontalArrangement="end"
                    modifiers={[fillMaxWidth(), padding(start, 20, end, 12)]}
                  >
                    <SourcePicker manga={manga} />
                  </Row>
                </Surface>
              )}
              {onChapters && next.length > 0 && (
                <SeasonGroup
                  title="Next season"
                  chapters={next}
                  above
                  manga={downloadManga}
                  source={downloadSource}
                  entryId={manga.mediaListEntry?.id}
                  continue$={continue$}
                >
                  <HiddenSequels manga={manga} />
                </SeasonGroup>
              )}
              {onChapters &&
                chapters.length + earlier.length + next.length === 0 && (
                  <Box modifiers={[fillMaxWidth(), background(sheet)]}>
                    {loading ? <LoadingState /> : <EmptyState {...empty} />}
                  </Box>
                )}
              {onChapters && (
                <LazyColumn.Items
                  data={chapters}
                  keyExtractor={(chapter) => String(chapter.id)}
                >
                  {({ item, index }) => (
                    // Padding before the row is its margin, painted as the sheet.
                    <Box
                      modifiers={[
                        background(sheet),
                        padding(start, index === 0 ? 0 : SEGMENTED_GAP, end, 0),
                        fillMaxWidth(),
                      ]}
                    >
                      <ChapterItem
                        chapter={item}
                        manga={downloadManga}
                        source={downloadSource}
                        entryId={manga.mediaListEntry?.id}
                        continue$={continue$}
                        index={index}
                        count={chapters.length}
                      />
                    </Box>
                  )}
                </LazyColumn.Items>
              )}
              {onChapters && earlier.length > 0 && (
                <SeasonGroup
                  title="Earlier seasons"
                  chapters={earlier}
                  manga={downloadManga}
                  source={downloadSource}
                  entryId={manga.mediaListEntry?.id}
                  continue$={continue$}
                />
              )}
              {/* Not contentPadding: the sheet runs under the FAB to the
                bottom. */}
              <Box
                modifiers={[
                  fillMaxWidth(),
                  height(FAB_ROOM),
                  background(sheet),
                ]}
              />
            </LazyColumn>
          </Box>
        </PullToRefreshBox>
        {onChapters && (
          <Box modifiers={[padding(0, 0, end, 16)]}>
            <Computed>
              {() => (
                <ContinueButton
                  continue$={continue$}
                  onPress={onContinue}
                  expanded={atTop$.get()}
                />
              )}
            </Computed>
          </Box>
        )}
      </Box>
    </Host>
  );
}
