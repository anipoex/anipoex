import { HStack, List, Section, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowSeparator,
  listSectionMargins,
  listSectionSpacing,
  listStyle,
  offset,
  padding,
  refreshable,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { cn } from "panelui-native/utils/cn";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { Host } from "@/components/ui/host";
import { ListFooter } from "@/features/manga/components/list-footer";
import { RowsSkeleton } from "@/features/manga/components/rows-skeleton";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useDetailTab } from "../../hooks/use-detail-tab";
import { ChapterItem } from "../chapter-item";
import { Community } from "../community";
import { DetailHeader } from "../detail-header";
import { ART_HEIGHT, Hero } from "../hero";
import { ReviewItem } from "../review-item";
import { SourcePicker } from "../source-picker";
import { NO_INSETS } from "./constants";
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

// insetGrouped's margin above the first section, which the hero must cover.
const LIST_TOP = 35;

/**
 * An inset-grouped `List`: the header is a bare full-width row with the hero
 * drawn up behind the navigation bar, the chapters a native card section.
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
  onRefresh,
  community,
  className,
}: DetailListProps) {
  const rowBackground = listRowBackground(useThemeColor("surface-secondary"));
  const [tab, setTab] = useDetailTab();
  const reviews = useReviews(manga.id, tab === "reviews");
  const threads = useThreads(manga.id, tab === "community");
  const discussionsHeader = (
    <DiscussionsHeader
      mangaId={manga.id}
      sortKey={threads.sortKey}
      onSort={threads.setSort}
      onNewThread={threads.newThread}
    />
  );
  const bare = [
    NO_INSETS,
    listRowBackground("clear"),
    listRowSeparator("hidden"),
  ];
  const { downloadManga, downloadSource } = useDownloadTarget(manga);
  const item = {
    manga: downloadManga,
    source: downloadSource,
    entryId: manga.mediaListEntry?.id,
    continue$,
  };
  // The switch above names the section and counts it.
  const sectionHeader = (
    <HStack>
      <Spacer />
      <SourcePicker manga={manga} />
    </HStack>
  );

  return (
    <Host className={cn("flex-1", className)}>
      <List
        modifiers={[
          listStyle("insetGrouped"),
          scrollContentBackground("hidden"),
          // The header's own bottom padding is the gap above the chapters.
          listSectionSpacing(0),
          refreshable(async () => {
            await onRefresh();
          }),
        ]}
      >
        {/* iOS 26+: below that the section keeps its side margins. */}
        <Section
          modifiers={[listSectionMargins({ length: 0, edges: "horizontal" })]}
        >
          <VStack
            alignment="leading"
            spacing={0}
            modifiers={[
              NO_INSETS,
              listRowBackground("clear"),
              listRowSeparator("hidden"),
            ]}
          >
            {/* A row's top edge can't move up, so the hero is only drawn
                higher (layout unchanged) and the header pulled up by as
                much. */}
            <VStack modifiers={[offset({ y: -(maxHeaderHeight + LIST_TOP) })]}>
              <Hero
                manga={manga}
                maxHeaderHeight={maxHeaderHeight}
                bleed={LIST_TOP}
              />
            </VStack>
            <VStack
              modifiers={[
                padding({ top: -(ART_HEIGHT + maxHeaderHeight + LIST_TOP) }),
              ]}
            >
              <DetailHeader
                manga={manga}
                continue$={continue$}
                onContinue={onContinue}
              />
            </VStack>
          </VStack>
        </Section>

        {/* Rows of this List, as the chapters are: another scroll view would
            stop the large title collapsing. */}
        <Section>
          <TabSwitch total={total} tab={tab} onTab={setTab} />
        </Section>

        {tab === "community" ? (
          <>
            <Section>
              {/* The section's own margins, as the chapters' card has. */}
              <VStack modifiers={[...bare, padding({ bottom: 12 })]}>
                <Community mangaId={manga.id} {...community} />
              </VStack>
            </Section>
            {!threads.complete && threads.busy ? (
              <Section header={discussionsHeader} modifiers={[rowBackground]}>
                <VStack modifiers={[NO_INSETS]}>
                  <RowsSkeleton label="Loading discussions" />
                </VStack>
              </Section>
            ) : threads.complete && threads.items.length === 0 ? (
              <Section
                header={discussionsHeader}
                modifiers={[listRowBackground("clear")]}
              >
                <EmptyState
                  title="No discussions yet"
                  description="Nobody has started a thread for this manga."
                  actions={
                    threads.newThread && [
                      { label: "New thread", onPress: threads.newThread },
                    ]
                  }
                />
              </Section>
            ) : (
              <>
                <Section header={discussionsHeader} modifiers={[rowBackground]}>
                  <List.ForEach
                    data={threads.items}
                    keyExtractor={(thread) => String(thread.id)}
                    modifiers={[NO_INSETS]}
                  >
                    {({ item: thread }) => (
                      <ThreadItem thread={thread} mangaId={manga.id} />
                    )}
                  </List.ForEach>
                </Section>
                <Section modifiers={[listRowBackground("clear")]}>
                  <ListFooter
                    key={String(threads.busy)}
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
                </Section>
              </>
            )}
          </>
        ) : tab === "reviews" ? (
          reviews.items.length === 0 ? (
            <Section modifiers={[listRowBackground("clear")]}>
              <ReviewsState
                mangaId={manga.id}
                complete={reviews.complete}
                {...community}
              />
            </Section>
          ) : (
            <>
              <Section modifiers={[rowBackground]}>
                <List.ForEach
                  data={reviews.items}
                  keyExtractor={(review) => String(review.id)}
                  modifiers={[NO_INSETS]}
                >
                  {({ item: review }) => <ReviewItem review={review} />}
                </List.ForEach>
              </Section>
              <Section modifiers={[listRowBackground("clear")]}>
                <ListFooter
                  key={String(reviews.busy)}
                  loadingMore={reviews.busy}
                  moreFailed={reviews.moreFailed}
                  ended={reviews.ended}
                  failedText="Couldn't load more reviews"
                  endText="No more reviews"
                  onLoadMore={reviews.loadMore}
                />
              </Section>
            </>
          )
        ) : chapters.length + earlier.length + next.length === 0 ? (
          <Section
            header={sectionHeader}
            modifiers={[listRowBackground("clear")]}
          >
            {loading ? <LoadingState /> : <EmptyState {...empty} />}
          </Section>
        ) : (
          <>
            {/* Its own section, so an open one doesn't run into this
                season's rows; the header stays on top, as on Android. */}
            {next.length > 0 && (
              <Section header={sectionHeader} modifiers={[rowBackground]}>
                <SeasonGroup title="Next season" chapters={next} {...item}>
                  <HiddenSequels manga={manga} />
                </SeasonGroup>
              </Section>
            )}
            {chapters.length + earlier.length > 0 && (
              <Section
                header={next.length > 0 ? undefined : sectionHeader}
                modifiers={[rowBackground]}
              >
                <List.ForEach
                  data={chapters}
                  keyExtractor={(chapter) => String(chapter.id)}
                  modifiers={[NO_INSETS]}
                >
                  {({ item: chapter }) => (
                    <ChapterItem chapter={chapter} {...item} />
                  )}
                </List.ForEach>
                {earlier.length > 0 && (
                  <SeasonGroup
                    title="Earlier seasons"
                    chapters={earlier}
                    {...item}
                  />
                )}
              </Section>
            )}
          </>
        )}
      </List>
    </Host>
  );
}
