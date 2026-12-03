import {
  Box,
  Column,
  LazyColumn,
  PullToRefreshBox,
  Row,
  Shape,
  Spacer,
  Surface,
} from "@expo/ui/jetpack-compose";
import {
  background,
  fillMaxSize,
  fillMaxWidth,
  height,
  offset,
  padding,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { Computed, useObservable } from "@legendapp/state/react";
import { cn } from "panelui-native/utils/cn";
import { useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { CountedTitle } from "@/components/native/jetpack-compose/counted-title";
import { heading } from "@/components/native/jetpack-compose/heading";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import { role } from "@/components/native/jetpack-compose/role";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { stateDescription } from "@/components/native/jetpack-compose/state-description";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { useSetHeaderScrolled } from "@/hooks/use-header-scroll";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { ChapterItemProps } from "../chapter-item";
import { ChapterItem } from "../chapter-item";
import { ContinueButton } from "../continue-button";
import { DetailHeader } from "../detail-header";
import { Hero } from "../hero";
import { SourcePicker } from "../source-picker";
import type { DetailListProps } from "./detail-list";
import { useDownloadTarget } from "./hooks/use-download-target";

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
              <Surface color={sheet} shape={SHEET} modifiers={[fillMaxWidth()]}>
                <Row
                  verticalAlignment="center"
                  horizontalArrangement={{ spacedBy: 8 }}
                  modifiers={[padding(start, 20, end, 12)]}
                >
                  {/* Not primary: the color is left for the Continue action. */}
                  <CountedTitle
                    title="Chapters"
                    count={total}
                    typography="titleLarge"
                  />
                  <Spacer modifiers={[weight(1)]} />
                  <SourcePicker manga={manga} />
                </Row>
              </Surface>
              {next.length > 0 && (
                <SeasonGroup
                  title="Next season"
                  chapters={next}
                  above
                  manga={downloadManga}
                  source={downloadSource}
                  entryId={manga.mediaListEntry?.id}
                  continue$={continue$}
                  start={start}
                  end={end}
                />
              )}
              {chapters.length + earlier.length + next.length === 0 && (
                <Box modifiers={[fillMaxWidth(), background(sheet)]}>
                  {loading ? <LoadingState /> : <EmptyState {...empty} />}
                </Box>
              )}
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
              {earlier.length > 0 && (
                <SeasonGroup
                  title="Earlier seasons"
                  chapters={earlier}
                  manga={downloadManga}
                  source={downloadSource}
                  entryId={manga.mediaListEntry?.id}
                  continue$={continue$}
                  start={start}
                  end={end}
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
      </Box>
    </Host>
  );
}

type SeasonGroupProps = Pick<
  ChapterItemProps,
  "manga" | "source" | "entryId" | "continue$"
> & {
  title: string;
  chapters: DetailListProps["earlier"];
  /** Over the season's chapters, so the gap goes below it. */
  above?: boolean;
  start: number;
  end: number;
};

/**
 * Another season's rows, closed under a header. Its open state is its own: in
 * the list, a toggle re-ran every chapter row's callback.
 */
function SeasonGroup({
  title,
  chapters,
  above,
  start,
  end,
  ...item
}: SeasonGroupProps) {
  const m3 = useThemeM3Colors();
  const sheet = m3.surfaceContainerLowest;
  const [open, setOpen] = useState(false);
  const count = 1 + (open ? chapters.length : 0);

  return (
    <>
      <Box
        modifiers={[
          background(sheet),
          padding(start, above ? 0 : 12, end, 0),
          fillMaxWidth(),
        ]}
      >
        <SegmentedListItem
          index={0}
          count={count}
          colors={{ containerColor: m3.surfaceContainerLow }}
          onPress={() => setOpen(!open)}
          modifiers={[
            role("button"),
            heading(),
            stateDescription(open ? "Expanded" : "Collapsed"),
          ]}
        >
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 8 }}
          >
            <Text style={{ fontWeight: "500" }}>{title}</Text>
            <Badge>{chapters.length}</Badge>
          </Row>
          <SegmentedListItem.Trailing>
            <Icon name={open ? Icons.collapse : Icons.expand} />
          </SegmentedListItem.Trailing>
        </SegmentedListItem>
      </Box>
      {open && (
        <LazyColumn.Items
          data={chapters}
          keyExtractor={(chapter) => String(chapter.id)}
        >
          {({ item: chapter, index }) => (
            <Box
              modifiers={[
                background(sheet),
                padding(start, SEGMENTED_GAP, end, 0),
                fillMaxWidth(),
              ]}
            >
              <ChapterItem
                chapter={chapter}
                {...item}
                index={index + 1}
                count={count}
              />
            </Box>
          )}
        </LazyColumn.Items>
      )}
      {above && (
        <Box modifiers={[fillMaxWidth(), height(12), background(sheet)]} />
      )}
    </>
  );
}
