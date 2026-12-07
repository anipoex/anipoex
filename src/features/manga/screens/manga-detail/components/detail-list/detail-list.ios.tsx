import {
  Button,
  HStack,
  List,
  Picker,
  Section,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityValue,
  buttonStyle,
  listRowBackground,
  listRowInsets,
  listRowSeparator,
  listSectionMargins,
  listSectionSpacing,
  listStyle,
  offset,
  padding,
  pickerStyle,
  refreshable,
  scrollContentBackground,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { cn } from "panelui-native/utils/cn";
import { useState } from "react";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useDetailTab } from "../../hooks/use-detail-tab";
import { DETAIL_TABS, type DetailTab, tabLabels } from "../../utils/detail-tab";
import type { ChapterItemProps } from "../chapter-item";
import { ChapterItem } from "../chapter-item";
import { Community } from "../community";
import { DetailHeader } from "../detail-header";
import { ART_HEIGHT, Hero } from "../hero";
import { SourcePicker } from "../source-picker";
import type { DetailListProps } from "./detail-list";
import { useDownloadTarget } from "./hooks/use-download-target";

const NO_INSETS = listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 });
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
          <Picker
            selection={tab}
            onSelectionChange={(next) => setTab(next as DetailTab)}
            modifiers={[
              pickerStyle("segmented"),
              ...bare,
              padding({ horizontal: GUTTER, bottom: 16 }),
            ]}
          >
            {tabLabels(total).map((label, index) => (
              <Text key={label} modifiers={[tag(DETAIL_TABS[index].key)]}>
                {label}
              </Text>
            ))}
          </Picker>
        </Section>

        {tab === "community" ? (
          <Section>
            <VStack
              modifiers={[...bare, padding({ horizontal: GUTTER, bottom: 24 })]}
            >
              <Community mangaId={manga.id} {...community} />
            </VStack>
          </Section>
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
                <SeasonGroup title="Next season" chapters={next} {...item} />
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

type SeasonGroupProps = Pick<
  ChapterItemProps,
  "manga" | "source" | "entryId" | "continue$"
> & { title: string; chapters: DetailListProps["earlier"] };

/**
 * Another season's rows, closed under a header. Its open state is its own: in
 * the list, a toggle re-ran every chapter row's callback.
 */
function SeasonGroup({ title, chapters, ...item }: SeasonGroupProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Not a DisclosureGroup: its row is a stateless heading of its own, a
          state on the label made a second element and on it reached the rows. */}
      <Button
        onPress={() => setOpen(!open)}
        modifiers={[
          buttonStyle("plain"),
          accessibilityAddTraits(["isHeader", "isButton"]),
          accessibilityValue(open ? "Expanded" : "Collapsed"),
        ]}
      >
        <HStack spacing={8} modifiers={ROW_FILL}>
          <Text>{title}</Text>
          <Badge>{chapters.length}</Badge>
          <Spacer />
          <Icon
            name={open ? Icons.chevronDown : Icons.chevronRight}
            size={14}
            muted
          />
        </HStack>
      </Button>
      {/* Mounted only while open: most never open it. */}
      {open && (
        <List.ForEach
          data={chapters}
          keyExtractor={(chapter) => String(chapter.id)}
          modifiers={[NO_INSETS]}
        >
          {({ item: chapter }) => <ChapterItem chapter={chapter} {...item} />}
        </List.ForEach>
      )}
    </>
  );
}
