import { Box, Column } from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  padding,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import { ButtonGroup } from "@/components/native/jetpack-compose/button-group";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Host } from "@/components/ui/host";
import { Icons } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import { useSetHeaderScrolled } from "@/hooks/use-header-scroll";
import { useSidePadding } from "@/hooks/use-side-padding";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { settings$ } from "@/state/settings";
import {
  PRESET_LABELS,
  PRESET_NOTES,
  PRESETS,
  type Preset,
  SECTIONS,
  type SectionId,
  sourceOf,
} from "../../constants";
import { moved, toggled, withPreset } from "../../utils/home-layout";
import { useSectionOrder } from "./hooks/use-section-order";

const PRESET_KEYS = Object.keys(PRESETS) as Preset[];

/**
 * Presets as a button group, then every section with its switch. M3 has no
 * drag to reorder a lazy list: a row's long-press menu moves it.
 */
export function HomeLayout() {
  const preset = useValue(settings$.home.preset);
  const order = useSectionOrder();
  const headerHeight = useHeaderHeight();
  const setHeaderScrolled = useSetHeaderScrolled();
  const sides = useSidePadding();
  const m3 = useThemeM3Colors();
  const selected = PRESET_KEYS.indexOf(preset as Preset);

  return (
    <>
      <Stack.Title>Home layout</Stack.Title>
      <Host className="flex-1" style={{ marginTop: headerHeight }}>
        <Box
          modifiers={[fillMaxSize(), pinnedScrollBehavior(setHeaderScrolled)]}
        >
          <Column
            modifiers={[
              verticalScroll(),
              fillMaxWidth(),
              padding(sides.start, 8, sides.end, GUTTER),
            ]}
          >
            <ButtonGroup
              options={PRESET_KEYS.map((key) => PRESET_LABELS[key])}
              selected={selected < 0 ? [] : [selected]}
              onChange={(index) =>
                settings$.home.set(withPreset(PRESET_KEYS[index]))
              }
              modifiers={[fillMaxWidth()]}
            />
            <Text
              style={{ typography: "bodyMedium" }}
              color={m3.onSurfaceVariant}
              modifiers={[padding(4, 8, 4, 0)]}
            >
              {PRESET_NOTES[preset]}
            </Text>
            <Text
              style={{ typography: "titleSmall" }}
              color={m3.primary}
              modifiers={[padding(4, 24, 4, 8)]}
            >
              Sections
            </Text>
            <Column verticalArrangement={{ spacedBy: SEGMENTED_GAP }}>
              {order.map((id, i) => (
                <SectionRow key={id} id={id} index={i} count={order.length} />
              ))}
            </Column>
            <Text
              style={{ typography: "bodySmall" }}
              color={m3.onSurfaceVariant}
              modifiers={[padding(4, 8, 4, 0)]}
            >
              Long-press a section to move it.
            </Text>
          </Column>
        </Box>
      </Host>
    </>
  );
}

const SectionRow = memo(function SectionRow({
  id,
  index: i,
  count,
}: {
  id: SectionId;
  index: number;
  count: number;
}) {
  const on = useValue(() => settings$.home.on.get().includes(id));
  const m3 = useThemeM3Colors();
  const toggle = () => settings$.home.set(toggled(settings$.home.peek(), id));
  const move = (to: number) =>
    settings$.home.set(moved(settings$.home.peek(), id, to));

  return (
    <ContextMenu
      items={[
        {
          label: "Move up",
          icon: Icons.moveUp,
          disabled: i === 0,
          onPress: () => move(i - 1),
        },
        {
          label: "Move down",
          icon: Icons.moveDown,
          disabled: i === count - 1,
          onPress: () => move(i + 1),
        },
        {
          label: "Move to top",
          icon: Icons.moveToTop,
          disabled: i === 0,
          onPress: () => move(0),
        },
      ]}
    >
      <SegmentedListItem
        index={i}
        count={count}
        colors={{ containerColor: m3.surfaceContainerLow }}
        checked={on}
        onPress={toggle}
      >
        <Text>{SECTIONS[id].title}</Text>
        {!!sourceOf(id) && (
          <SegmentedListItem.Supporting>
            <Text style={{ typography: "bodyMedium" }}>{sourceOf(id)}</Text>
          </SegmentedListItem.Supporting>
        )}
      </SegmentedListItem>
    </ContextMenu>
  );
});
