import {
  Box,
  Button,
  Column,
  RangeSlider,
  Row,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  fillMaxWidth,
  padding,
  selectableGroup,
  semantics,
  size,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { type ReactNode, useRef, useState } from "react";
import { ButtonGroup } from "@/components/native/jetpack-compose/button-group";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Menu } from "@/components/ui/menu";
import {
  normalizeRange,
  RANGE_KEYS,
  RANGE_LIMITS,
  type RangeKey,
  withoutFilters,
} from "@/features/manga/utils/search-params";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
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
  rangeLabel,
  YEARS,
} from "../utils";
import type { FiltersPanelProps } from "./filters-panel";

const STATUS_ROWS = [{ value: undefined, label: ANY }, ...STATUS_OPTIONS];
const COUNTRY_LABELS = [ANY, ...COUNTRY_OPTIONS.map((o) => o.short)];
const COUNTRY_NAMES = [ANY, ...COUNTRY_OPTIONS.map((o) => o.label)];
// M3 Expressive's slider handle: a custom one only to name it for TalkBack.
const HANDLE = { width: 4, height: 44 };

/**
 * Status as M3 single-select rows, country as a button group, each range as
 * a two-handle slider. Beside the grid, never in its rows; applies on close.
 */
export function FiltersPanel({ params, onChange }: FiltersPanelProps) {
  const open = useValue(filtersOpen$);
  const close = () => closeFilters(params, onChange);

  return (
    // Full height, so Show results stays pinned under the scrolling filters.
    <BottomSheet isPresented={open} onDismiss={close} snapPoints={["full"]}>
      <Column
        verticalArrangement={{ spacedBy: 24 }}
        modifiers={[
          fillMaxWidth(),
          weight(1),
          verticalScroll(),
          padding(16, 0, 16, 16),
        ]}
      >
        <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Text
            style={{ typography: "titleLarge" }}
            modifiers={[weight(1), heading()]}
          >
            Filters
          </Text>
          <TextButton
            onClick={() =>
              filtersDraft$.set(withoutFilters(filtersDraft$.peek()))
            }
          >
            <Text style={{ typography: "labelLarge" }}>Clear all</Text>
          </TextButton>
        </Row>
        <Group label="Publishing status">
          <StatusRows />
        </Group>
        <Group label="Country of origin">
          <CountryGroup />
        </Group>
        <YearRow />
        <Group label="Ranges">
          {RANGE_KEYS.map((key) => (
            <RangeField key={key} id={key} />
          ))}
        </Group>
      </Column>
      <Button
        onClick={close}
        modifiers={[fillMaxWidth(), padding(16, 8, 16, 16)]}
      >
        <Text style={{ typography: "labelLarge" }}>Show results</Text>
      </Button>
    </BottomSheet>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  const m3 = useThemeM3Colors();
  return (
    <Column verticalArrangement={{ spacedBy: 12 }}>
      <Text
        style={{ typography: "titleSmall" }}
        color={m3.onSurfaceVariant}
        modifiers={[heading()]}
      >
        {label}
      </Text>
      {children}
    </Column>
  );
}

function StatusRows() {
  const status = useValue(filtersDraft$.status);

  return (
    <Column
      verticalArrangement={{ spacedBy: SEGMENTED_GAP }}
      modifiers={[selectableGroup()]}
    >
      {STATUS_ROWS.map(({ value, label }, index) => (
        <SegmentedListItem
          key={label}
          index={index}
          count={STATUS_ROWS.length}
          selected={status === value}
          onPress={() => filtersDraft$.status.set(value)}
        >
          <Text>{label}</Text>
        </SegmentedListItem>
      ))}
    </Column>
  );
}

function CountryGroup() {
  const country = useValue(filtersDraft$.country);
  const selected = COUNTRY_OPTIONS.findIndex((o) => o.value === country) + 1;

  return (
    <ButtonGroup
      options={COUNTRY_LABELS}
      descriptions={COUNTRY_NAMES}
      selected={[selected]}
      onChange={(index) =>
        filtersDraft$.country.set(COUNTRY_OPTIONS[index - 1]?.value)
      }
      modifiers={[fillMaxWidth()]}
    />
  );
}

function YearRow() {
  const m3 = useThemeM3Colors();
  const year = useValue(filtersDraft$.year);

  return (
    <Menu
      items={[
        {
          label: ANY,
          checked: year == null,
          onPress: () => filtersDraft$.year.set(undefined),
        },
        ...YEARS.map((y) => ({
          label: String(y),
          checked: y === year,
          onPress: () => filtersDraft$.year.set(y),
        })),
      ]}
    >
      <YearItem value={year ? String(year) : ANY} color={m3.onSurfaceVariant} />
    </Menu>
  );
}

// The menu hands its opener in as `onPress`.
function YearItem({
  value,
  color,
  onPress,
}: {
  value: string;
  color: string;
  onPress?: () => void;
}) {
  return (
    <SegmentedListItem index={0} count={1} onPress={onPress}>
      <Text>Year</Text>
      <SegmentedListItem.Trailing>
        <Text style={{ typography: "bodyMedium" }} color={color}>
          {value}
        </Text>
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
}

/**
 * The slider keeps its own value while dragged and the label follows it; the
 * draft takes it when the drag ends.
 */
function RangeField({ id }: { id: RangeKey }) {
  const m3 = useThemeM3Colors();
  const range = useValue(filtersDraft$[id]);
  const ends = rangeEnds(id, range);
  const limits = RANGE_LIMITS[id];
  const [live, setLive] = useState<{ min: number; max: number }>();
  // The end of a tap comes in the same frame as its change, before `live`.
  const latest = useRef<{ min: number; max: number }>(undefined);
  const shown = normalizeRange(id, live ?? ends);
  const value = shown ? rangeLabel(id, shown) : ANY;

  return (
    <Column>
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        {/* One heading stop with its value: TalkBack read "Any" apart. */}
        <Text
          style={{ typography: "bodyLarge" }}
          modifiers={[
            weight(1),
            heading(),
            semantics({ contentDescription: `${RANGE_LABELS[id]}, ${value}` }),
          ]}
        >
          {RANGE_LABELS[id]}
        </Text>
        <Text
          style={{ typography: "bodyMedium" }}
          color={m3.onSurfaceVariant}
          modifiers={[clearAndSetSemantics()]}
        >
          {value}
        </Text>
      </Row>
      <RangeSlider
        startValue={ends.min}
        endValue={ends.max}
        trackRange={{ start: limits.min, endInclusive: limits.max }}
        onValueChange={({ start, endInclusive }) => {
          latest.current = {
            min: Math.round(start),
            max: Math.round(endInclusive),
          };
          setLive(latest.current);
        }}
        onValueChangeFinished={() => {
          if (latest.current)
            filtersDraft$[id].set(normalizeRange(id, latest.current));
          latest.current = undefined;
          setLive(undefined);
        }}
      >
        <RangeSlider.StartThumb>
          <Handle label={`${RANGE_LABELS[id]} from`} color={m3.primary} />
        </RangeSlider.StartThumb>
        <RangeSlider.EndThumb>
          <Handle label={`${RANGE_LABELS[id]} to`} color={m3.primary} />
        </RangeSlider.EndThumb>
      </RangeSlider>
    </Column>
  );
}

function Handle({ label, color }: { label: string; color: string }) {
  return (
    <Box
      modifiers={[
        size(HANDLE.width, HANDLE.height),
        clip({ type: "roundedCorner", radius: HANDLE.width / 2 }),
        background(color),
        semantics({ contentDescription: label }),
      ]}
    />
  );
}
