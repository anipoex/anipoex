import { Box, LazyColumn, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  fillMaxWidth,
  height,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { useDeferredValue, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { heading } from "@/components/native/jetpack-compose/heading";
import { role } from "@/components/native/jetpack-compose/role";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { stateDescription } from "@/components/native/jetpack-compose/state-description";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { ChapterItem } from "../../chapter-item";
import type { SeasonGroupProps } from "./season-group";

/**
 * Another season's rows, closed under a header. Its open state is its own: in
 * the list, a toggle re-ran every chapter row's callback.
 */
export function SeasonGroup({
  title,
  chapters,
  above,
  children,
  ...item
}: SeasonGroupProps) {
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const start = GUTTER + insets.left;
  const end = GUTTER + insets.right;
  const sheet = m3.surfaceContainerLowest;
  const [open, setOpen] = useState(false);
  // The rows, after the chevron.
  const shown = useDeferredValue(open);
  const count = 1 + (shown ? chapters.length : 0);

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
      {shown && (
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
      {children && (
        <Box
          modifiers={[
            background(sheet),
            padding(start, 0, end, 0),
            fillMaxWidth(),
          ]}
        >
          {children}
        </Box>
      )}
      {above && (
        <Box modifiers={[fillMaxWidth(), height(12), background(sheet)]} />
      )}
    </>
  );
}
