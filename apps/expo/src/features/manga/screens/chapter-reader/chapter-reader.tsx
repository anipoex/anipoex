import { Computed, useObservable } from "@legendapp/state/react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import {
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  useWindowDimensions,
  View,
} from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import type { LegendListRef } from "@/components/layout/legend-list";
import { LegendList } from "@/components/layout/legend-list";
import {
  isRuntimeAvailable,
  RUNTIME_UNAVAILABLE,
  type SourcePage,
} from "@/features/extensions";
import { useMangaEntry } from "@/features/manga/hooks/use-manga-entry";
import { useRouteMangaKey } from "@/features/manga/hooks/use-route-manga-key";
import { useSourceChapters } from "@/features/manga/hooks/use-source-chapters";
import { useSourceMatch } from "@/features/manga/hooks/use-source-match";
import { mangaHref } from "@/features/manga/utils/manga-key";
import { nextChapter } from "@/features/manga/utils/next-chapter";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import { ChapterEnd } from "./components/chapter-end";
import { PageCount } from "./components/page-count";
import { PageImage, PLACEHOLDER_RATIO } from "./components/page-image";
import { ReaderTitle } from "./components/reader-title";
import { ZoomView, type ZoomViewRef } from "./components/zoom-view";
import { MAX_COLUMN } from "./constants";
import { useChapterPages } from "./hooks/use-chapter-pages";
import { useReadingProgress } from "./hooks/use-reading-progress";
import { useSavePosition } from "./hooks/use-save-position";
import { useStartPosition } from "./hooks/use-start-position";
import { loadAhead } from "./utils/load-page";

const COLUMN = {
  width: "100%",
  maxWidth: MAX_COLUMN,
  marginInline: "auto",
} as const;
/** Scroll distance before the header hides: about its own height. */
const HIDE_AFTER = 80;
const FOLLOW_FOOTER = { animated: true, on: { footerLayout: true } };

const chapterName = (chapter: Chapter | undefined) =>
  !chapter
    ? ""
    : chapter.number >= 0
      ? `Chapter ${chapter.number}`
      : chapter.title;

export function ChapterReader() {
  const { chapter: chapterUrl } = useLocalSearchParams<{
    /** The chapter's url in its source. */
    chapter: string;
  }>();
  const router = useRouter();
  const key = useRouteMangaKey();
  const { manga, loading: mangaLoading } = useMangaEntry(key);
  const { match, matching } = useSourceMatch(key);
  // The list the detail stored; fetched when there is none or it's behind.
  const {
    chapters,
    loading: chaptersLoading,
    refreshing: chaptersRefreshing,
  } = useSourceChapters(key, match);
  const current = chapters.find((chapter) => chapter.id === chapterUrl);
  // Pages wait for the list: some sources find them by the chapter's memo.
  const { pages, loading, error, reload } = useChapterPages(
    key,
    chaptersLoading && !chaptersRefreshing ? undefined : match?.sourceId,
    chapterUrl,
    current?.memo ?? undefined,
  );
  const visible$ = useObservable(true);
  const listRef = useRef<LegendListRef>(null);
  const zoomRef = useRef<ZoomViewRef>(null);
  const lastScroll = useRef(0);
  // Where this run down began: the last turn up, or a tap showing the header.
  const runStart = useRef(0);
  const { width } = useWindowDimensions();
  const page$ = useObservable(1);
  const progress = useReadingProgress(manga, chapterUrl, key);

  const savePositionOnScroll = useSavePosition({
    mangaKey: key,
    sourceId: match?.sourceId,
    chapter: current,
    pages: pages.length,
    listRef,
    finished: progress.finished,
  });

  const start = useStartPosition({
    mangaKey: key,
    sourceId: match?.sourceId,
    chapterId: chapterUrl,
    pages: pages.length,
    listRef,
  });
  const [draggedIn, setDraggedIn] = useState<string>();
  const next = current && nextChapter(chapters, current);
  const name = chapterName(current);

  const back = () =>
    router.canGoBack()
      ? router.back()
      : router.replace(key ? mangaHref(key) : "/");
  const toggle = useCallback(() => {
    runStart.current = lastScroll.current;
    visible$.set((shown) => !shown);
  }, [visible$]);
  const onPagePress = useCallback(
    (event: GestureResponderEvent) => zoomRef.current?.press(event),
    [],
  );
  // Reading on hides the header; back at the top it shows again.
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = event.nativeEvent.contentOffset.y;
      if (y <= 0) visible$.set(true);
      else if (y < lastScroll.current) runStart.current = y;
      else if (y - runStart.current > HIDE_AFTER) visible$.set(false);
      lastScroll.current = y;
      savePositionOnScroll();
    },
    [visible$, savePositionOnScroll],
  );
  const sourceId = match?.sourceId;
  // Pages only come with a source, so the null is never drawn.
  const renderItem = useCallback(
    ({ item }: { item: SourcePage }) =>
      sourceId ? (
        <PageImage
          sourceId={sourceId}
          page={item}
          onPress={onPagePress}
          onRetry={reload}
        />
      ) : null,
    [sourceId, onPagePress, reload],
  );
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { index: number }[] }) => {
      const first = Math.min(...viewableItems.map((token) => token.index));
      if (!Number.isFinite(first)) return;
      page$.set(first + 1);
      if (sourceId) loadAhead(sourceId, pages, first + 1);
    },
    [page$.set, sourceId, pages],
  );
  // shortcut: an end reached before the chapter list or manga loads is not
  // retried until the user scrolls back to it; retry on load if that shows up.
  const onEndReached = () => {
    if (current && manga && !mangaLoading && pages.length > 0)
      progress.reached(current);
  };

  const onDragStart = () => {
    start.onScrollBeginDrag();
    setDraggedIn(chapterUrl);
  };

  const body =
    !match && !matching ? (
      <EmptyState
        title="Couldn't load this chapter"
        description={
          isRuntimeAvailable
            ? "Pick a source for this manga first."
            : RUNTIME_UNAVAILABLE
        }
      />
    ) : pages.length === 0 && (loading || matching) ? (
      <LoadingState />
    ) : error && pages.length === 0 ? (
      <EmptyState
        title="Couldn't load this chapter"
        description={error}
        actions={[{ label: "Retry", onPress: reload }]}
      />
    ) : (
      // A new chapter starts from its first page, at 1x.
      <ZoomView
        key={chapterUrl}
        ref={zoomRef}
        listRef={listRef}
        onTap={toggle}
        onDragStart={onDragStart}
      >
        {({ refScrollView, renderScrollComponent, bottomSpace }) => (
          <LegendList
            ref={listRef}
            refScrollView={refScrollView}
            renderScrollComponent={renderScrollComponent}
            data={pages}
            keyExtractor={(item) => String(item.index)}
            // Each page keeps its measured ratio and failed state; a recycled
            // row would show another page's.
            recycleItems={false}
            // A page not yet loaded is this tall. The default (100) makes ~15
            // containers, each keeping its page decoded.
            estimatedItemSize={Math.min(width, MAX_COLUMN) / PLACEHOLDER_RATIO}
            initialScrollIndex={start.initialScrollIndex}
            onItemSizeChanged={start.onItemSizeChanged}
            onScrollBeginDrag={onDragStart}
            contentContainerStyle={COLUMN}
            ListFooterComponentStyle={{ paddingBottom: bottomSpace }}
            renderItem={renderItem}
            onViewableItemsChanged={onViewableItemsChanged}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onEndReached={onEndReached}
            // Fires once the end block is on screen, not half a screen early.
            onEndReachedThreshold={0.2}
            // The save's box opens below the end. Only after a drag: a one-page
            // chapter starts at its end. Not zoomed: `bottomSpace` grows it too.
            maintainScrollAtEnd={
              Platform.OS === "android" &&
              draggedIn === chapterUrl &&
              progress.save.state !== "none" &&
              bottomSpace === 0 &&
              FOLLOW_FOOTER
            }
            ListFooterComponent={
              <ChapterEnd
                chapter={name}
                save={progress.save}
                onUndo={progress.undo}
                onAdd={progress.add}
                onNotNow={progress.notNow}
                next={
                  next && {
                    label:
                      next.number >= 0
                        ? `Load chapter ${next.number}`
                        : "Load next chapter",
                    onPress: () => {
                      page$.set(1);
                      visible$.set(true);
                      router.setParams({ chapter: next.id });
                    },
                  }
                }
                onBack={back}
              />
            }
          />
        )}
      </ZoomView>
    );

  return (
    <>
      <Computed>
        {() => (
          <Stack.Header
            // With no pages there's no tap to bring it back, and it holds the
            // back button: a next chapter loading after a scroll down hid it.
            hidden={pages.length > 0 && !visible$.get()}
            blurEffect="systemChromeMaterial"
          />
        )}
      </Computed>
      <Stack.Screen options={{ title: name }} />
      <ReaderTitle title={manga?.title?.userPreferred} chapter={name} />
      <View className="bg-background flex-1">
        {body}
        <Computed>
          {() =>
            visible$.get() && <PageCount page$={page$} count={pages.length} />
          }
        </Computed>
      </View>
    </>
  );
}
