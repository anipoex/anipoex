import { useValue } from "@legendapp/state/react";
import { Field } from "panelui-web/field";
import { Inspector } from "panelui-web/inspector";
import { Select } from "panelui-web/select";
import { Slider } from "panelui-web/slider";
import { useState } from "react";
import { View } from "react-native";
import { AnimatedVisibility } from "@/components/ui/animated-visibility";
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
import { filtersOpen$, rangeEnds, YEARS } from "../utils";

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
    // The parent's gap moves inside the fold, so a closed panel leaves none.
    // `inert` sits outside: the fold keeps its children as last shown.
    <div inert={!open} className="-mt-3">
      {/* Kept mounted: a slider's pending commit still lands after a close. */}
      <AnimatedVisibility visible={open}>
        <View className="pt-3">
          <Inspector>
            <Inspector.Panel className="w-auto flex-1">
              <Inspector.Section>
                <Inspector.SectionContent className="flex-row flex-wrap gap-x-4 gap-y-3">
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
                    onChange={(year) =>
                      set({ year: year ? Number(year) : undefined })
                    }
                  />
                </Inspector.SectionContent>
              </Inspector.Section>
              <Inspector.Separator />
              <Inspector.Section>
                <Inspector.SectionTitle>Ranges</Inspector.SectionTitle>
                <Inspector.SectionContent className="flex-row flex-wrap gap-x-4 gap-y-3">
                  {RANGE_KEYS.map((key) => (
                    <RangeField
                      key={key}
                      id={key}
                      params={params}
                      onChange={(range) => set({ [key]: range })}
                    />
                  ))}
                </Inspector.SectionContent>
              </Inspector.Section>
            </Inspector.Panel>
          </Inspector>
        </View>
      </AnimatedVisibility>
    </div>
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
    <Field className="min-w-48 flex-1">
      <Field.Label>{label}</Field.Label>
      <Select
        items={items}
        value={value ?? ANY_VALUE}
        onValueChange={(next) =>
          onChange(!next || next === ANY_VALUE ? undefined : (next as T))
        }
      >
        <Select.Trigger>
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
    </Field>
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
  const limits = RANGE_LIMITS[id];

  return (
    <Slider
      label={RANGE_LABELS[id]}
      min={limits.min}
      max={limits.max}
      step={1}
      // No thousands comma; the top of a count means "or more".
      format={(n: number) =>
        n === limits.max && id !== "years" ? `${n}+` : String(n)
      }
      value={drag ?? [ends.min, ends.max]}
      onValueChange={setDrag}
      onValueCommitted={(next) =>
        commit.run(normalizeRange(id, { min: next[0], max: next[1] }))
      }
      className="min-w-48 flex-1"
    />
  );
}
