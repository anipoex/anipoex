import {
  Box,
  LazyColumn,
  PullToRefreshBox,
  Row,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  onVisibilityChanged,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { Loader } from "@/components/ui/loader";
import { entryKey } from "@/features/manga/utils/to-entries";
import { OVERSCAN_ROWS } from "./constants";
import { GridItem } from "./grid-item";
import { useGridData } from "./hooks/use-grid-data";
import type { MangaGridProps } from "./manga-grid";
import { cellWidth, toRows } from "./utils";

/** Between the cards of a row. */
const GAP = 8;

/**
 * Renders inside the screen's Host: one for the whole grid, as a Host per card
 * made scrolling crawl. @expo/ui has no lazy grid: rows go down a `LazyColumn`.
 */
export function MangaGrid({
  manga$,
  loading,
  empty,
  header,
  footer,
  scrollKey,
  onRefresh,
  refreshing = false,
  onEndReached,
  selectable,
  selecting,
  community,
  onPick,
  link,
  bottomInset = 0,
}: MangaGridProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { manga, settling, columns, titlePosition, listKey } = useGridData(
    manga$,
    scrollKey,
  );
  const start = GUTTER + insets.left;
  const end = GUTTER + insets.right;
  const cell = cellWidth(width - start - end, columns, GAP);
  const below = titlePosition !== "over";
  // A new result loads inside the list: its header (the search chips) stays.
  const rows = loading ? [] : toRows(manga, columns);

  return (
    <PullToRefreshBox
      isRefreshing={refreshing}
      // The error link toasts a failure; this stops an unhandled rejection.
      onRefresh={() => void onRefresh?.().catch(() => {})}
      contentAlignment="topCenter"
      modifiers={[fillMaxSize()]}
    >
      <LazyColumn
        key={listKey}
        modifiers={[fillMaxSize()]}
        verticalArrangement={{ spacedBy: below ? 20 : 8 }}
        contentPadding={{
          top: 8,
          bottom: GUTTER + bottomInset,
        }}
      >
        {header}
        <LazyColumn.Items
          data={rows}
          keyExtractor={(row) => row.map(entryKey).join()}
          overscanCount={OVERSCAN_ROWS}
          // `below` puts two title lines and the caption under the cover.
          estimatedItemSize={cell * 1.5 + (below ? 68 : 0)}
        >
          {({ item: row }) => (
            <Row
              verticalAlignment="top"
              horizontalArrangement={{ spacedBy: GAP }}
              modifiers={[padding(start, 0, end, 0)]}
            >
              {row.map((item) => (
                <GridItem
                  key={entryKey(item)}
                  item={item}
                  titlePosition={titlePosition}
                  width={cell}
                  selectable={selectable}
                  selecting={selecting}
                  community={community}
                  onPick={onPick}
                  link={link}
                  compact={columns >= 4}
                />
              ))}
            </Row>
          )}
        </LazyColumn.Items>
        {onEndReached && rows.length > 0 && (
          // Loads the next page as it scrolls into view.
          <Box
            contentAlignment="center"
            modifiers={[
              fillMaxWidth(),
              onVisibilityChanged((visible) => visible && onEndReached()),
            ]}
          >
            <Loader />
          </Box>
        )}
        {rows.length > 0 && footer}
      </LazyColumn>
      {/* Over the list, not in it: a lazy item has no height to fill. */}
      {loading ? <LoadingState /> : rows.length === 0 && !settling && empty}
    </PullToRefreshBox>
  );
}
