import type { Observable } from "@legendapp/state";
import { useFocusEffect } from "expo-router";
import {
  useHeaderHeight,
  useNavigationState,
} from "expo-router/react-navigation";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { Frame } from "panelui-web/frame";
import {
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ScrollView, View } from "react-native";
import { LinearTransition } from "react-native-reanimated";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { HeaderInsetView } from "@/components/layout/header-inset-view";
import {
  LegendList,
  type LegendListRef,
} from "@/components/layout/legend-list";
import { ListFooter } from "@/features/manga/components/list-footer";
import { RowsSkeleton } from "@/features/manga/components/rows-skeleton";
import { isSheetOverDetail } from "@/features/manga/utils/source-list-href";
import type { ThreadSummary } from "@/features/manga/utils/threads";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useHeaderScroll } from "@/hooks/use-header-scroll";
import { useScrollSync } from "@/hooks/use-scroll-sync";
import type { Continue$ } from "../../hooks/use-continue";
import { useDetailTab } from "../../hooks/use-detail-tab";
import type { DetailTab } from "../../utils/detail-tab";
import { ChapterItem } from "../chapter-item";
import { readFrom } from "../chapter-item/utils/read-from";
import type { CommunityState } from "../community";
import { ContinueButton } from "../continue-button";
import { DetailHeader } from "../detail-header";
import { DetailSidebar } from "../detail-sidebar";
import { ART_HEIGHT, Hero } from "../hero";
import { ReviewItem } from "../review-item";
import { SourcePicker } from "../source-picker";
import { DiscussionsAction } from "./discussions-action";
import { HiddenSequels } from "./hidden-sequels";
import { useDownloadTarget } from "./hooks/use-download-target";
import { useReviews } from "./hooks/use-reviews";
import { useThreads } from "./hooks/use-threads";
import { ReviewsState } from "./reviews-state";
import { SeasonRow } from "./season-row";
import { TabsHeader } from "./tabs-header";
import { ThreadItem } from "./thread-item";

export interface DetailListProps {
  manga: MangaDetail;
  chapters: Chapter[];
  /** The prequel's chapters on its page, under one closed group. */
  earlier: Chapter[];
  /** A finished manga's chapters past its total, its sequel's, likewise. */
  next: Chapter[];
  /** The count in the chapters' section header. */
  total: number;
  continue$: Continue$;
  /** Opens `continue$`'s action. */
  onContinue: () => void;
  /** The header at rest, from the screen's `useMaxHeaderHeight`. */
  maxHeaderHeight: number;
  /** Shown instead of `empty` while chapters load and none are listed. */
  loading?: boolean;
  empty: { title: string; description?: string };
  /** Pull to refresh, iOS and Android only. */
  refreshing: boolean;
  onRefresh: () => Promise<unknown> | undefined;
  /**
   * Set while the title is scrolled away, for the header to show it.
   * @platform web
   */
  titleOut$: Observable<boolean>;
  community: CommunityState;
  className?: string;
}

/** The section header's row in the list, so it can stick. */
const HEADER = "header" as const;
const EARLIER = "earlier" as const;
const NEXT = "next" as const;
const DISCUSSIONS = "discussions" as const;
const EMPTY = "empty" as const;
const REVIEWS = "reviews" as const;
type Row =
  | Chapter
  | ThreadSummary
  | typeof REVIEWS
  | typeof HEADER
  | typeof EARLIER
  | typeof NEXT
  | typeof DISCUSSIONS
  | typeof EMPTY;
const STICKY = [0];

/** Rows are slices of one card. No shadow: one per row would seam the row above. */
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
  titleOut$,
  community,
  maxHeaderHeight,
  className,
}: DetailListProps) {
  const headerScroll = useHeaderScroll();
  const headerHeight = useHeaderHeight();
  const wide = useBreakpoint().isAtLeast("lg");
  // Toasts rise above the floating Continue; on focus, since a web stack keeps
  // this screen mounted under the one pushed over it.
  useFocusEffect(
    useCallback(() => {
      if (wide) return;
      document.body.style.setProperty(
        "--toast-room",
        "calc(var(--spacing-gb) + 3.5rem)",
      );
      return () => document.body.style.removeProperty("--toast-room");
    }, [wide]),
  );
  const entryId = manga.mediaListEntry?.id;
  const { downloadManga, downloadSource } = useDownloadTarget(manga);
  const covered = useNavigationState((state) =>
    isSheetOverDetail(state, manga.key),
  );
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [nextOpen, setNextOpen] = useState(false);
  const hero = <Hero manga={manga} maxHeaderHeight={maxHeaderHeight} />;
  const [routeTab, setTab] = useDetailTab();
  // A local manga has no AniList discussions or reviews.
  const tab = manga.local ? "chapters" : routeTab;
  const reviews = useReviews(manga.local ? null : manga.id, tab === "reviews");
  const threads = useThreads(manga.id, tab === "discussions");
  const threadsLoading =
    tab === "discussions" && !threads.complete && threads.busy;
  const idBase = useId();
  const tabId = (key: DetailTab) => `${idBase}-${key}`;
  const panelId = `${idBase}-panel`;
  const list = useRef<LegendListRef>(null);
  // Where the chapters were left, for coming back.
  const chaptersScroll = useRef(0);
  const switchTab = (next: DetailTab) => {
    const state = list.current?.getState();
    if (state && tab === "chapters") chaptersScroll.current = state.scroll;
    setTab(next);
  };
  const shownTab = useRef(tab);
  const root = useRef<View>(null);
  const rootView = root as unknown as RefObject<HTMLElement | null>;
  // Chapters come back where left; switched while pinned, a tab opens at its top.
  useEffect(() => {
    const state = list.current?.getState();
    if (!state || shownTab.current === tab) return;
    shownTab.current = tab;
    if (tab === "chapters" && chaptersScroll.current > state.scroll)
      void list.current?.scrollToOffset({
        offset: chaptersScroll.current,
        animated: false,
      });
    // Pinned as `useStuck` marks it: the sticky index alone also holds before
    // the tabs pin on desktop, and scrolled the hero away.
    else if (rootView.current?.querySelector("[data-stuck]"))
      void list.current?.scrollToIndex({
        index: 0,
        viewOffset: headerHeight,
        animated: false,
      });
  }, [tab, headerHeight]);

  // LegendList checks its end only as it scrolls or grows: a refresh that
  // shortens the reviews under a reader at the end asks for the next page.
  const reviewCount = reviews.items.length;
  const counted = useRef(reviewCount);
  const loadMore = useRef(reviews.loadMore);
  useEffect(() => {
    loadMore.current = reviews.loadMore;
  });
  useEffect(() => {
    const shrank = reviewCount < counted.current;
    counted.current = reviewCount;
    if (!shrank || tab !== "reviews") return;
    // Two frames: the list measures the shorter cell in between.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (list.current?.getState().isNearEnd) loadMore.current();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewCount, tab]);
  const header = (attached: boolean) => (
    <TabsHeader
      total={total}
      action={
        tab === "chapters" ? (
          <SourcePicker manga={manga} />
        ) : tab === "discussions" ? (
          <DiscussionsAction
            mangaId={manga.id}
            sortKey={threads.sortKey}
            onSort={threads.setSort}
            onNewThread={threads.newThread}
          />
        ) : undefined
      }
      attached={attached}
      chaptersOnly={manga.local}
      tab={tab}
      onTab={switchTab}
      tabId={tabId}
      panelId={panelId}
    />
  );
  const listed = chapters.length + earlier.length + next.length > 0;
  // The tabs stay row 0 in every state: moved, they'd remount and drop focus.
  const rows: Row[] =
    tab === "discussions"
      ? [HEADER, DISCUSSIONS, ...threads.items]
      : tab === "reviews"
        ? [HEADER, REVIEWS]
        : listed
          ? [
              HEADER,
              ...(next.length > 0 ? [NEXT] : []),
              ...(nextOpen ? next : []),
              ...chapters,
              ...(earlier.length > 0 ? [EARLIER] : []),
              ...(earlierOpen ? earlier : []),
            ]
          : [HEADER, EMPTY];
  const last = rows.length - 1;
  // Next season ends a card of its own, so this season's rows start a new one.
  const nextEnd = next.length > 0 ? 1 + (nextOpen ? next.length : 0) : -1;

  // Relative: an absolute offset from the shorter sidebar threw the chapters
  // back near the top. Own key: a detail pushed over this one scrolls alone.
  const syncKey = useId();
  const sidebarSync = useScrollSync({ syncKey, syncType: "relative" });
  const listSync = useScrollSync({ syncKey, syncType: "relative" });

  return (
    <View
      ref={root}
      // The hidden row's Show finds the card's rows within this detail only.
      {...{ dataSet: { detail: manga.id } }}
      className={cn("flex-1", className)}
    >
      {wide && (
        <View pointerEvents="none" className="absolute inset-x-0 top-0">
          {hero}
        </View>
      )}
      <View className="flex-1 flex-row">
        {wide && (
          <ScrollView
            ref={sidebarSync.ref}
            showsVerticalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            {...headerScroll}
            onScroll={(event) => {
              headerScroll.onScroll?.(event);
              sidebarSync.onScroll?.(event);
            }}
            onScrollBeginDrag={() => {
              sidebarSync.setActive();
            }}
          >
            <HeaderInsetView className="gutters pb-gb pl-gx box-content w-66 pr-4">
              <DetailSidebar
                manga={manga}
                community={community}
                continue$={continue$}
                onContinue={onContinue}
              />
            </HeaderInsetView>
          </ScrollView>
        )}
        <View className="flex-1">
          <LegendList
            ref={list}
            visibleWhenBlurred={covered}
            refScrollView={listSync.ref}
            {...headerScroll}
            onScroll={(event) => {
              headerScroll.onScroll?.(event);
              listSync.onScroll?.(event);
            }}
            onScrollBeginDrag={() => {
              listSync.setActive();
            }}
            onEndReached={
              tab === "reviews" && !reviews.moreFailed
                ? reviews.loadMore
                : tab === "discussions" &&
                    !threads.moreFailed &&
                    !threads.paused
                  ? threads.loadMore
                  : undefined
            }
            data={rows}
            keyExtractor={(row) =>
              typeof row === "string"
                ? row
                : "replies" in row
                  ? `thread-${row.id}`
                  : row.id
            }
            getItemType={(row) =>
              typeof row === "string"
                ? row
                : "replies" in row
                  ? "thread"
                  : "chapter"
            }
            // Rows redraw only when this changes: a first save gives the entry
            // an id, the last row's rounding follows the count.
            extraData={`${entryId}:${last}:${downloadSource?.id}:${earlierOpen}:${nextOpen}:${tab}:${loading}:${empty.title}:${community.loading}:${reviews.items.length}:${reviews.complete}:${threads.items.length}:${threads.complete}:${threads.busy}:${threads.sortKey}:${!!threads.newThread}`}
            itemLayoutAnimation={LinearTransition}
            stickyHeaderIndices={STICKY}
            stickyHeaderConfig={{ offset: headerHeight }}
            contentContainerClassName="gutters pb-gb"
            ListHeaderComponent={
              <>
                {wide ? (
                  <HeaderInsetView />
                ) : (
                  <View style={{ marginBottom: -ART_HEIGHT }}>{hero}</View>
                )}
                <DetailHeader
                  manga={manga}
                  community={community}
                  continue$={continue$}
                  onContinue={onContinue}
                  titleOut$={titleOut$}
                />
              </>
            }
            renderItem={({ item, index }) =>
              item === HEADER ? (
                header(
                  tab === "chapters"
                    ? listed
                    : tab === "reviews"
                      ? reviews.items.length > 0
                      : threads.items.length > 0 || threadsLoading,
                )
              ) : item === DISCUSSIONS ? (
                <View
                  role="tabpanel"
                  id={panelId}
                  aria-labelledby={tabId("discussions")}
                  className="gutters mx-gx lg:ml-4"
                >
                  {threads.complete && threads.items.length === 0 && (
                    <EmptyState
                      title="No discussions yet"
                      description="Nobody has started a thread for this manga."
                      actions={
                        threads.newThread && [
                          { label: "New thread", onPress: threads.newThread },
                        ]
                      }
                    />
                  )}
                </View>
              ) : item === REVIEWS ? (
                // One cell, so Reviews has a tabpanel as Discussions does;
                // its rows aren't recycled.
                <View
                  role="tabpanel"
                  id={panelId}
                  aria-labelledby={tabId("reviews")}
                >
                  {reviews.items.length > 0 ? (
                    <Frame className="gutters mx-gx rounded-t-none border-t-0 lg:ml-4">
                      <Frame.Panel data-attached="column">
                        {reviews.items.map((review) => (
                          <ReviewItem key={review.id} review={review} />
                        ))}
                      </Frame.Panel>
                    </Frame>
                  ) : (
                    <ReviewsState
                      mangaId={manga.id}
                      complete={reviews.complete}
                      {...community}
                    />
                  )}
                </View>
              ) : typeof item === "object" && "replies" in item ? (
                // Joined to the tabs above; the first opens the card, as the
                // first chapter does.
                <Frame
                  className={cn(
                    "gutters mx-gx rounded-t-none border-t-0 lg:ml-4",
                    index < last && "rounded-b-none border-b-0",
                  )}
                >
                  <Frame.Panel
                    data-attached="column"
                    className={cn(index > 2 && "rounded-t-none!")}
                  >
                    <ThreadItem thread={item} mangaId={manga.id} />
                  </Frame.Panel>
                </Frame>
              ) : item === EMPTY ? (
                loading ? (
                  <LoadingState />
                ) : (
                  <EmptyState {...empty} />
                )
              ) : (
                <Frame
                  className={cn(
                    "gutters mx-gx lg:ml-4",
                    index !== nextEnd + 1 && "rounded-t-none border-t-0",
                    index < last &&
                      index !== nextEnd &&
                      "rounded-b-none border-b-0",
                    index === nextEnd && "mb-3",
                  )}
                >
                  <Frame.Panel
                    data-attached="column"
                    className={cn(
                      index > 1 && index !== nextEnd + 1 && "rounded-t-none!",
                    )}
                  >
                    {item === EARLIER ? (
                      <SeasonRow
                        title="Earlier seasons"
                        count={earlier.length}
                        open={earlierOpen}
                        onToggle={() => setEarlierOpen((open) => !open)}
                      />
                    ) : item === NEXT ? (
                      <SeasonRow
                        title="Next season"
                        count={next.length}
                        open={nextOpen}
                        onToggle={() => setNextOpen((open) => !open)}
                      />
                    ) : (
                      <ChapterItem
                        chapter={item}
                        manga={downloadManga}
                        source={downloadSource}
                        {...readFrom(manga)}
                        continue$={continue$}
                      />
                    )}
                  </Frame.Panel>
                  {index === nextEnd && <HiddenSequels manga={manga} />}
                </Frame>
              )
            }
            // The reviews' next page; elsewhere, room for the floating Continue.
            ListFooterComponent={
              threadsLoading ? (
                <Frame className="gutters mx-gx rounded-t-none border-t-0 lg:ml-4">
                  <Frame.Panel>
                    <RowsSkeleton label="Loading discussions" />
                  </Frame.Panel>
                </Frame>
              ) : tab === "discussions" &&
                !(threads.complete && threads.items.length === 0) ? (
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
              ) : tab === "reviews" && reviews.items.length > 0 ? (
                <ListFooter
                  loadingMore={reviews.busy}
                  moreFailed={reviews.moreFailed}
                  ended={reviews.ended}
                  failedText="Couldn't load more reviews"
                  endText="No more reviews"
                  onLoadMore={reviews.loadMore}
                />
              ) : (
                <View className="h-16 lg:hidden" />
              )
            }
          />
          {!wide && tab === "chapters" && (
            // Above the floating tab bar; desktop shows it in the side column.
            <View
              pointerEvents="box-none"
              className="gutters px-gx pb-gb absolute inset-x-0 bottom-0 items-center"
            >
              <ContinueButton
                continue$={continue$}
                onPress={onContinue}
                className="shadow-lg"
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
