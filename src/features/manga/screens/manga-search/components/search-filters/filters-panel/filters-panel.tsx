import { useValue } from "@legendapp/state/react";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Select } from "panelui-web/select";
import { Slider } from "panelui-web/slider";
import { useState } from "react";
import { View } from "react-native";
import {
  formatRange,
  normalizeRange,
  RANGE_KEYS,
  RANGE_LIMITS,
  type RangeKey,
  type SearchParams,
} from "@/features/manga/utils/search-params";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import {
  ANY,
  COUNTRY_OPTIONS,
  RANGE_LABELS,
  STATUS_OPTIONS,
} from "../constants";
import { filtersOpen$, rangeEnds, rangeLabel, YEARS } from "../utils";

export interface FiltersPanelProps {
  params: SearchParams;
  onChange: (next: SearchParams) => void;
}

const ANY_VALUE = "any";
// Each arrow key commits a step: wait for a pause, or a held key spends a
// request per step from AniList's shared 30 a minute.
const COMMIT_DELAY = 400;

/**
 * AniList's advanced filters, folded under the chips row. Each change applies
 * once it lands: a pick, or a slider let go.
 */
export function FiltersPanel({ params, onChange }: FiltersPanelProps) {
  const open = useValue(filtersOpen$);
  const set = (patch: Partial<SearchParams>) =>
    onChange({ ...params, ...patch });

  return (
    // Hidden, not unmounted: a slider's pending commit still lands after a close.
    <View
      className={cn(
        "bg-card border-border gap-3 rounded-2xl border p-4",
        !open && "hidden",
      )}
    >
      <View className="flex-row flex-wrap gap-x-4 gap-y-3">
        <Choice
          label="Publishing status"
          value={params.status}
          options={STATUS_OPTIONS}
          onChange={(status) => set({ status })}
        />
        <Choice
          label="Country of origin"
          value={params.country}
          options={COUNTRY_OPTIONS}
          onChange={(country) => set({ country })}
        />
        <Choice
          label="Year"
          value={params.year?.toString()}
          options={YEARS.map((year) => ({
            value: String(year),
            label: String(year),
          }))}
          onChange={(year) => set({ year: year ? Number(year) : undefined })}
        />
      </View>
      <View className="flex-row flex-wrap gap-x-4 gap-y-3">
        {RANGE_KEYS.map((key) => (
          <RangeField
            key={key}
            id={key}
            params={params}
            onChange={(range) => set({ [key]: range })}
          />
        ))}
      </View>
    </View>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (value: T | undefined) => void;
}) {
  const items = [{ value: ANY_VALUE, label: ANY }, ...options];

  return (
    <View className="min-w-48 flex-1 gap-1.5">
      <Typography type="body-xs" muted>
        {label}
      </Typography>
      <Select
        items={items}
        value={value ?? ANY_VALUE}
        onValueChange={(next) =>
          onChange(!next || next === ANY_VALUE ? undefined : (next as T))
        }
      >
        <Select.Trigger size="sm" aria-label={label} className="w-full">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {items.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              {item.label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
    </View>
  );
}

function RangeField({
  id,
  params,
  onChange,
}: {
  id: RangeKey;
  params: SearchParams;
  onChange: (range: SearchParams[RangeKey]) => void;
}) {
  const ends = rangeEnds(id, params[id]);
  // A drag's value, kept past its commit until the URL brings the range back.
  const [drag, setDrag] = useState<number[]>();
  const applied = params[id] ? formatRange(params[id]) : "";
  const [seen, setSeen] = useState(applied);
  if (seen !== applied) {
    setSeen(applied);
    setDrag(undefined);
  }
  const commit = useDebouncedCallback(onChange, COMMIT_DELAY);
  const value = drag ?? [ends.min, ends.max];
  const [min, max] = value;
  const live = normalizeRange(id, { min, max });
  const limits = RANGE_LIMITS[id];

  return (
    <View className="min-w-48 flex-1 gap-1.5">
      <View className="flex-row justify-between gap-2">
        <Typography type="body-xs" muted>
          {RANGE_LABELS[id]}
        </Typography>
        <Typography type="body-xs">
          {live ? rangeLabel(id, live) : ANY}
        </Typography>
      </View>
      {/* The handles sit centered on the track's ends: room keeps them in. */}
      <View className="px-2">
        <Slider
          variant="line"
          aria-label={RANGE_LABELS[id]}
          min={limits.min}
          max={limits.max}
          step={1}
          // Read out as the label shows it: no thousands comma, "Any" at a limit.
          format={(n: number) =>
            n === limits.min || n === limits.max ? ANY : String(n)
          }
          value={value}
          onValueChange={setDrag}
          onValueCommitted={(next) =>
            commit.run(normalizeRange(id, { min: next[0], max: next[1] }))
          }
        />
      </View>
    </View>
  );
}
