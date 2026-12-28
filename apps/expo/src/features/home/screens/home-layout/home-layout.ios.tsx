import { List, Picker, Section, Toggle } from "@expo/ui/swift-ui";
import {
  environment,
  foregroundStyle,
  listRowBackground,
  listStyle,
  onTapGesture,
  pickerStyle,
  scrollContentBackground,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack } from "expo-router";
import { memo } from "react";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Host } from "@/components/ui/host";
import { useThemeColor } from "@/hooks/use-theme-color";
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

/**
 * The List stays in edit mode, so every section shows its reorder handle; a
 * custom layout leaves the picker with no segment selected.
 */
export function HomeLayout() {
  const preset = useValue(settings$.home.preset);
  const order = useSectionOrder();
  // The theme's surfaces, not the system's grouped grays.
  const rowBackground = listRowBackground(useThemeColor("surface-secondary"));

  const move = (sources: number[], destination: number) => {
    const from = sources[0];
    if (from === undefined) return;
    // SwiftUI's destination counts the moved row in place.
    const to = destination > from ? destination - 1 : destination;
    settings$.home.set(moved(settings$.home.peek(), order[from], to));
  };

  return (
    <>
      <Stack.Title>Home layout</Stack.Title>
      <Host className="flex-1">
        <List
          modifiers={[
            listStyle("insetGrouped"),
            scrollContentBackground("hidden"),
            environment("editMode", "active"),
            useFont(),
          ]}
        >
          <Section
            modifiers={[rowBackground]}
            title="Preset"
            footer={<Text textStyle="footnote">{PRESET_NOTES[preset]}</Text>}
          >
            <Picker
              selection={preset}
              onSelectionChange={(next) =>
                next !== "custom" && settings$.home.set(withPreset(next))
              }
              modifiers={[pickerStyle("segmented")]}
            >
              {(Object.keys(PRESETS) as Preset[]).map((key) => (
                <Text key={key} modifiers={[tag(key)]}>
                  {PRESET_LABELS[key]}
                </Text>
              ))}
            </Picker>
          </Section>
          <Section modifiers={[rowBackground]} title="Sections">
            <List.ForEach
              data={order}
              keyExtractor={(id) => id}
              recycling={false}
              onMove={move}
            >
              {({ item: id }) => <SectionRow id={id} />}
            </List.ForEach>
          </Section>
        </List>
      </Host>
    </>
  );
}

const SectionRow = memo(function SectionRow({ id }: { id: SectionId }) {
  const on = useValue(() => settings$.home.on.get().includes(id));
  const toggle = () => settings$.home.set(toggled(settings$.home.peek(), id));

  return (
    <Toggle
      isOn={on}
      onIsOnChange={toggle}
      modifiers={[...ROW_FILL, onTapGesture(toggle)]}
    >
      <Text>{SECTIONS[id].title}</Text>
      {!!sourceOf(id) && (
        <Text modifiers={[foregroundStyle("secondary")]}>{sourceOf(id)}</Text>
      )}
    </Toggle>
  );
});
