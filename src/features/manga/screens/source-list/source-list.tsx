import { Computed } from "@legendapp/state/react";
import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { ButtonGroup } from "panelui-web/button-group";
import { Sheet } from "panelui-web/sheet";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { LinearTransition } from "react-native-reanimated";
import { EmptyState } from "@/components/blocks/empty-state";
import { LegendList } from "@/components/layout/legend-list";
import { Badge } from "@/components/ui/badge";
import { BottomSheet, SHEET_CLOSE_MS } from "@/components/ui/bottom-sheet";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { Progress } from "@/components/ui/progress";
import { SearchBar } from "@/components/ui/search-bar";
import { OffsetSheet } from "@/features/manga/components/offset-sheet";
import { manualTitles } from "@/features/manga/state/manual-matches";
import {
  isScanBusy,
  probes$,
  scanningAll$,
  scanProgress$,
} from "@/features/manga/state/probes";
import {
  areTitleSearching,
  titleSearch$,
} from "@/features/manga/state/title-search";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { AvailableItem } from "./components/available-item";
import { ExcludedItem } from "./components/excluded-item";
import { SeasonStart } from "./components/season-start";
import { SectionHeader } from "./components/section-header";
import { useSourceActions } from "./hooks/use-source-actions";
import { useSourceList } from "./hooks/use-source-list";
import { useSources } from "./hooks/use-sources";
import { useTitleMode } from "./hooks/use-title-mode";
import { excludedMenuItems } from "./utils/row-content";
import { titleSearchItems } from "./utils/search-presets";
import { type SheetItem, sheetItemKey, sheetItems } from "./utils/sheet-items";
import { titleMenuItems } from "./utils/title-menu";

export interface ListBodyProps {
  manga: Pick<MangaDetail, "id" | "title" | "synonyms" | "coverImage">;
  read: number;
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}

/** Which source the chapter list reads, drawn as a sheet over the detail. */
export function SourceList() {
  const {
    manga,
    read,
    selectedId,
    expanded,
    pick,
    close: leave,
  } = useSourceList();
  const [open, setOpen] = useState(false);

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

  if (!manga) return null;
  return (
    <ListBody
      manga={manga}
      read={read}
      selectedId={selectedId}
      onSelect={(id) => {
        close();
        pick(id);
      }}
      isPresented={open}
      expanded={expanded}
      onDismiss={close}
    />
  );
}

function ListBody({
  manga,
  read,
  selectedId,
  onSelect,
  isPresented,
  expanded,
  onDismiss,
}: ListBodyProps & {
  isPresented: boolean;
  expanded: boolean;
  onDismiss: () => void;
}) {
  const { key, all, query, setQuery, available, excluded, empty, openedAt } =
    useSources({ mangaId: manga.id, read });
  const actions = useSourceActions({ manga, read, selectedId });
  // In the body, not the list's callback, so the Compiler keeps it stable.
  const excludedMenu = () =>
    excludedMenuItems(
      excluded,
      isScanBusy(key),
      areTitleSearching(
        key,
        excluded.map((row) => row.source.id),
      ),
      actions,
    );
  const title = useTitleMode(manga.id, key);
  const installed = all.length > 0;

  // One list, so both sections scroll as one; both empty shows the empty state.
  const items = sheetItems(available, excluded);
  const stickyIndices = items.flatMap((item, i) =>
    item.kind === "header" ? [i] : [],
  );
  const selectedAt = items.findIndex(
    (item) => item.kind === "available" && item.row.source.id === selectedId,
  );

  return (
    <BottomSheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      expanded={expanded || title.searching}
      contentKey={`${available.length}-${excluded.length}`}
      snapPoints={["half", "full"]}
      snapPointsDirection="bottom"
    >
      <View className="flex-1">
        <Sheet.Header className="p-4">
          <View className="flex-row items-center gap-2">
            <View>
              <Sheet.Title>
                Sources <Badge>{available.length + excluded.length}</Badge>
              </Sheet.Title>
              <Sheet.Description>
                <Computed>
                  {() => {
                    const progress = scanProgress$[key].get();

                    return progress ? (
                      `Scanning ${progress.done} of ${progress.total}`
                    ) : read > 0 ? (
                      <>
                        Read <Badge>c.{read}</Badge>
                      </>
                    ) : (
                      "Not started"
                    );
                  }}
                </Computed>
              </Sheet.Description>
            </View>
            <ButtonGroup
              aria-label="Sources actions"
              className="glass-chrome ms-auto rounded-full! border **:rounded-full!"
            >
              <Computed>
                {() => (
                  <Menu
                    items={titleSearchItems(
                      available,
                      excluded,
                      (id) => probes$[key][id].get(),
                      (id) => titleSearch$[key][id].status.get() !== undefined,
                      actions.searchSources,
                      () => actions.stopSearch(),
                    )}
                  >
                    <Button
                      variant={title.searching ? "default" : "ghost"}
                      size="icon"
                      disabled={!installed}
                      aria-label="Search titles"
                    >
                      <Icon name={Icons.searchTitles} />
                    </Button>
                  </Menu>
                )}
              </Computed>
              <Computed>
                {() => {
                  const scanning = scanningAll$[key].get() === true;
                  return (
                    <Button
                      variant="ghost"
                      size="icon"
                      // A plain browser has no sources, so nothing to scan.
                      disabled={!installed}
                      loading={scanning}
                      onClick={actions.scanAll}
                      aria-label="Scan all sources"
                    >
                      <Icon name={Icons.refresh} />
                    </Button>
                  );
                }}
              </Computed>
            </ButtonGroup>
          </View>
          {/* Full width: in the title column it pushed the buttons out. */}
          <SeasonStart mangaKey={key} selectedId={selectedId} />
        </Sheet.Header>

        {/* Rows draw their own inset: the sticky headers span the sheet. */}
        <View className="flex-1 gap-4">
          <Computed>
            {() => {
              const progress = scanProgress$[key].get();

              return progress ? (
                <View className="px-4">
                  <Progress value={progress.done} maxValue={progress.total} />
                </View>
              ) : null;
            }}
          </Computed>

          <View className="px-4">
            {title.searching ? (
              <SearchBar
                key={title.fieldKey}
                defaultValue={title.query}
                onChangeText={title.type}
                onSubmit={title.submit}
                placeholder="Title to search"
                spellCheck={false}
                accessory={
                  // The check follows the field: an edit unchecks the title.
                  <Computed>
                    {() => (
                      <Menu
                        items={titleMenuItems(
                          manga,
                          title.fieldText(),
                          title.pick,
                          manualTitles(manga.id),
                        )}
                      >
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          shape="pill"
                          aria-label="AniList titles"
                        >
                          <Icon name={Icons.swap} />
                        </Button>
                      </Menu>
                    )}
                  </Computed>
                }
              />
            ) : (
              <SearchBar
                defaultValue={query}
                debounce={150}
                onDebouncedChange={setQuery}
                placeholder="Search sources"
              />
            )}
          </View>

          <LegendList
            contentContainerClassName="pb-4"
            itemLayoutAnimation={LinearTransition}
            data={items}
            keyExtractor={sheetItemKey}
            getItemType={(item: SheetItem) => item.kind}
            extraData={selectedId}
            stickyHeaderIndices={stickyIndices}
            // Read once on open, so typing doesn't scroll; first rows need none.
            initialScrollIndex={
              selectedAt > 1
                ? { index: selectedAt, viewPosition: 0.5 }
                : undefined
            }
            ListEmptyComponent={<EmptyState {...empty} />}
            renderItem={({ item }) =>
              item.kind === "header" ? (
                item.id === "available" ? (
                  <SectionHeader title="Available" count={available.length} />
                ) : (
                  <SectionHeader
                    title="Excluded"
                    count={excluded.length}
                    menu={excludedMenu}
                    stuckVariant="destructive"
                  />
                )
              ) : item.kind === "no-sources" ? (
                <Typography type="body-sm" muted className="px-4">
                  No sources
                </Typography>
              ) : (
                <>
                  {item.index > 0 && (
                    <View role="separator" className="bg-border mx-4 h-px" />
                  )}
                  {item.kind === "available" ? (
                    <AvailableItem
                      source={item.row.source}
                      mangaKey={key}
                      sources={all}
                      read={read}
                      openedAt={openedAt}
                      selected={item.row.source.id === selectedId}
                      actions={actions}
                      onSelect={onSelect}
                    />
                  ) : (
                    <ExcludedItem
                      source={item.row.source}
                      reason={item.row.reason}
                      pinned={item.row.pinned}
                      mangaKey={key}
                      actions={actions}
                    />
                  )}
                </>
              )
            }
          />
        </View>
      </View>
      <OffsetSheet mangaId={manga.id} />
    </BottomSheet>
  );
}
