import {
  Button,
  HStack,
  List,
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
  refreshable,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { cn } from "panelui-native/utils/cn";
import { useState } from "react";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { ChapterItemProps } from "../chapter-item";
import { ChapterItem } from "../chapter-item";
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
  total,
  loading,
  empty,
  continue$,
  onContinue,
  maxHeaderHeight,
  onRefresh,
  className,
}: DetailListProps) {
  const rowBackground = listRowBackground(useThemeColor("surface-secondary"));
  const { downloadManga, downloadSource } = useDownloadTarget(manga);
  const item = {
    manga: downloadManga,
    source: downloadSource,
    entryId: manga.mediaListEntry?.id,
    continue$,
  };
  const sectionHeader = (
    <HStack spacing={12}>
      <Text>Chapters</Text>
      <Badge>{total}</Badge>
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

        {chapters.length + earlier.length === 0 ? (
          <Section
            header={sectionHeader}
            modifiers={[listRowBackground("clear")]}
          >
            {loading ? <LoadingState /> : <EmptyState {...empty} />}
          </Section>
        ) : (
          <Section header={sectionHeader} modifiers={[rowBackground]}>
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
              <EarlierSeasons earlier={earlier} {...item} />
            )}
          </Section>
        )}
      </List>
    </Host>
  );
}

type EarlierSeasonsProps = Pick<
  ChapterItemProps,
  "manga" | "source" | "entryId" | "continue$"
> & { earlier: DetailListProps["earlier"] };

/**
 * The prequel's rows, closed under a header. Its open state is its own: in the
 * list, a toggle re-ran every chapter row's callback.
 */
function EarlierSeasons({ earlier, ...item }: EarlierSeasonsProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Not a DisclosureGroup: its row is a stateless heading of its own, a
          state on the label made a second element and on it reached the rows. */}
      <Button
        onPress={() => setOpen(!open)}
        modifiers={[
          buttonStyle("plain"),
          accessibilityAddTraits(["isHeader"]),
          accessibilityValue(open ? "Expanded" : "Collapsed"),
        ]}
      >
        <HStack spacing={8} modifiers={ROW_FILL}>
          <Text>Earlier seasons</Text>
          <Badge>{earlier.length}</Badge>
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
          data={earlier}
          keyExtractor={(chapter) => String(chapter.id)}
          modifiers={[NO_INSETS]}
        >
          {({ item: chapter }) => <ChapterItem chapter={chapter} {...item} />}
        </List.ForEach>
      )}
    </>
  );
}
