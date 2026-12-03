import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { chooseSort, listOptions$ } from "@/features/manga/state/list-options";
import { SORT_KEYS } from "@/features/manga/utils/list-options";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { SORT_LABELS } from "../constants";
import { sortA11y } from "../utils/labels";
import type { SortRowProps } from "./sort-row";

export const SortRow = memo(function SortRow({ by, index }: SortRowProps) {
  const label = useValue(() => sortA11y(by, listOptions$.sort.get()));
  const ascending = useValue(() => {
    const sort = listOptions$.sort.get();
    return sort.by === by ? sort.ascending : undefined;
  });
  const m3 = useThemeM3Colors();
  const active = ascending !== undefined;

  return (
    // No `selected`: TalkBack can't press a chosen radio; this one reverses.
    <SegmentedListItem
      index={index}
      count={SORT_KEYS.length}
      colors={active ? { containerColor: m3.secondaryContainer } : undefined}
      onPress={() => chooseSort(by)}
      accessibilityLabel={label}
    >
      <Text color={active ? m3.onSecondaryContainer : undefined}>
        {SORT_LABELS[by]}
      </Text>
      <SegmentedListItem.Trailing>
        {active && (
          <Icon
            name={ascending ? Icons.moveUp : Icons.moveDown}
            color={m3.primary}
          />
        )}
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
});
