import {
  Button,
  Divider,
  HStack,
  List,
  Picker,
  Section,
  Spacer,
} from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  buttonStyle,
  frame,
  listRowBackground,
  listStyle,
  padding,
  scrollContentBackground,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { NumberInput } from "@/components/ui/number-input";
import {
  normalizeRange,
  RANGE_KEYS,
  RANGE_LIMITS,
  type RangeKey,
  type SearchCountry,
  type SearchStatus,
  withoutFilters,
} from "@/features/manga/utils/search-params";
import { useThemeColor } from "@/hooks/use-theme-color";
import {
  ANY,
  COUNTRY_OPTIONS,
  RANGE_LABELS,
  STATUS_OPTIONS,
} from "../constants";
import {
  closeFilters,
  filtersDraft$,
  filtersOpen$,
  rangeEnds,
  YEARS,
} from "../utils";
import type { FiltersPanelProps } from "./filters-panel";

const ANY_TAG = "any";

/**
 * A sheet of menu pickers, and each range as From and To fields: SwiftUI has
 * no two-handle slider. It applies when it closes.
 */
export function FiltersPanel({ params, onChange }: FiltersPanelProps) {
  // Every tab can hold a search: only the one on screen presents.
  const focused = useIsFocused();
  const open = useValue(filtersOpen$) && focused;
  const cell = useThemeColor("muted");
  const primary = useThemeColor("primary");
  const font = useFont();
  const close = () => closeFilters(params, onChange);

  return (
    <BottomSheet
      isPresented={open}
      onDismiss={close}
      snapPoints={[{ fraction: 0.8 }, "full"]}
    >
      <HStack modifiers={[padding({ horizontal: 16, top: 16, bottom: 8 })]}>
        <Button
          label="Clear all"
          onPress={() =>
            filtersDraft$.set(withoutFilters(filtersDraft$.peek()))
          }
          modifiers={[buttonStyle("borderless"), font]}
        />
        <Spacer />
        <Text weight="semibold">Filters</Text>
        <Spacer />
        <Button
          label="Done"
          onPress={close}
          modifiers={[buttonStyle("borderless"), useFont("body", "semibold")]}
        />
      </HStack>
      <Divider />
      <List
        modifiers={[
          listStyle("insetGrouped"),
          scrollContentBackground("hidden"),
          font,
        ]}
      >
        <Section modifiers={[listRowBackground(cell)]}>
          <Choices primary={primary} />
        </Section>
        {RANGE_KEYS.map((key) => (
          <Section
            key={key}
            title={RANGE_LABELS[key]}
            modifiers={[listRowBackground(cell)]}
          >
            <RangeFields id={key} />
          </Section>
        ))}
      </List>
    </BottomSheet>
  );
}

/** Keyed on the tint: a menu picker keeps the one it was built with. */
function Choices({ primary }: { primary: string }) {
  const status = useValue(filtersDraft$.status) ?? ANY_TAG;
  const country = useValue(filtersDraft$.country) ?? ANY_TAG;
  const year = useValue(filtersDraft$.year) ?? ANY_TAG;

  return (
    <>
      <Picker
        key={`status:${primary}`}
        label={<Text>Publishing status</Text>}
        selection={status}
        onSelectionChange={(v: string) =>
          filtersDraft$.status.set(
            v === ANY_TAG ? undefined : (v as SearchStatus),
          )
        }
      >
        <Text modifiers={[tag(ANY_TAG)]}>{ANY}</Text>
        {STATUS_OPTIONS.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </Text>
        ))}
      </Picker>
      <Picker
        key={`country:${primary}`}
        label={<Text>Country of origin</Text>}
        selection={country}
        onSelectionChange={(v: string) =>
          filtersDraft$.country.set(
            v === ANY_TAG ? undefined : (v as SearchCountry),
          )
        }
      >
        <Text modifiers={[tag(ANY_TAG)]}>{ANY}</Text>
        {COUNTRY_OPTIONS.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value)]}>
            {o.label}
          </Text>
        ))}
      </Picker>
      <Picker
        key={`year:${primary}`}
        label={<Text>Year</Text>}
        selection={String(year)}
        onSelectionChange={(v: string) =>
          filtersDraft$.year.set(v === ANY_TAG ? undefined : Number(v))
        }
      >
        <Text modifiers={[tag(ANY_TAG)]}>{ANY}</Text>
        {YEARS.map((y) => (
          <Text key={y} modifiers={[tag(String(y))]}>
            {String(y)}
          </Text>
        ))}
      </Picker>
    </>
  );
}

/**
 * Each field stops at the other, so the two never cross; a field at the
 * range's limit shows "Any". The labels share a width so the fields line up.
 */
function RangeFields({ id }: { id: RangeKey }) {
  const range = useValue(filtersDraft$[id]);
  const { min, max } = rangeEnds(id, range);
  const limits = RANGE_LIMITS[id];
  const set = (next: { min: number; max: number }) =>
    filtersDraft$[id].set(normalizeRange(id, next));

  return (
    <>
      <HStack spacing={12}>
        <EndLabel label="From" />
        <NumberInput
          label={`${RANGE_LABELS[id]} from`}
          value={min}
          min={limits.min}
          max={max}
          placeholder={ANY}
          placeholderAt={limits.min}
          onValueChange={(value) => set({ min: value, max })}
        />
      </HStack>
      <HStack spacing={12}>
        <EndLabel label="To" />
        <NumberInput
          label={`${RANGE_LABELS[id]} to`}
          value={max}
          min={min}
          max={limits.max}
          placeholder={ANY}
          placeholderAt={limits.max}
          onValueChange={(value) => set({ min, max: value })}
        />
      </HStack>
    </>
  );
}

/** Hidden from VoiceOver: each field already says which end it is. */
function EndLabel({ label }: { label: string }) {
  return (
    <Text
      modifiers={[
        frame({ width: 44, alignment: "leading" }),
        accessibilityHidden(true),
      ]}
    >
      {label}
    </Text>
  );
}
