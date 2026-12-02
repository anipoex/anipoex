import { useValue } from "@legendapp/state/react";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Select } from "panelui-web/select";
import { View } from "react-native";
import { ActiveFilters } from "@/components/blocks/active-filters";
import { Icon, Icons } from "@/components/ui/icon";
import type {
  SearchFormat,
  SearchParams,
} from "@/features/manga/utils/search-params";
import {
  filterCount,
  hasRelevance,
  sortOf,
  withoutFilters,
  withRecommended,
} from "@/features/manga/utils/search-params";
import { FORMAT_OPTIONS, RECOMMENDED_LABEL } from "./constants";
import { FiltersPanel } from "./filters-panel";
import { activeFilters, filtersOpen$, sortOptions } from "./utils";

export interface SearchFiltersProps {
  params: SearchParams;
  onChange: (next: SearchParams) => void;
}

const ALL = "all";

/**
 * Format chips, Filters, the sort and the genre, in a row that scrolls when
 * narrow; the Filters panel folds out under it, and what it set shows as
 * chips that clear one each.
 */
export function SearchFilters({ params, onChange }: SearchFiltersProps) {
  const open = useValue(filtersOpen$);
  const count = filterCount(params);
  const active = activeFilters(params, onChange);

  return (
    <View className="gap-3 py-4">
      {/* Wraps when narrow, so Sort never runs off the screen. */}
      <View className="flex-row flex-wrap items-center gap-2">
        <Chip
          size="sm"
          pressed={!!params.recommended}
          onPressedChange={(on) => onChange(withRecommended(params, on))}
        >
          {RECOMMENDED_LABEL}
        </Chip>
        <Chip.Group
          aria-label="Format"
          multiple={false}
          value={[params.format ?? ALL]}
          // Pressing the chosen chip empties the group: keep it chosen.
          onValueChange={([value]) =>
            value &&
            onChange({
              ...params,
              format: value === ALL ? undefined : (value as SearchFormat),
            })
          }
          className="flex-nowrap"
        >
          {FORMAT_OPTIONS.map(({ value, label }) => (
            <Chip key={label} value={value ?? ALL} size="sm">
              {label}
            </Chip>
          ))}
        </Chip.Group>
        {/* Checked when filters are set, as on every platform; open is expanded. */}
        <Chip
          size="sm"
          pressed={count > 0}
          onPressedChange={() => filtersOpen$.set(!open)}
          aria-expanded={open}
          aria-label={count ? `Filters, ${count} set` : "Filters"}
        >
          {!count && <Icon name={Icons.filter} size={14} />}
          {count ? `Filters · ${count}` : "Filters"}
        </Chip>
        <Select
          items={sortOptions(hasRelevance(params))}
          value={sortOf(params)}
          onValueChange={(sort) => sort && onChange({ ...params, sort })}
        >
          <Select.Trigger
            variant="pill"
            size="sm"
            aria-label="Sort"
            className="h-6 gap-1 px-2"
          >
            <Select.Value className="text-xs" />
          </Select.Trigger>
          <Select.Content>
            {sortOptions(hasRelevance(params)).map(({ value, label }) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        {params.genre && (
          <Chip
            size="sm"
            onRemove={() => onChange({ ...params, genre: undefined })}
            removeLabel={`Remove ${params.genre}`}
          >
            {params.genre}
          </Chip>
        )}
      </View>
      <FiltersPanel params={params} onChange={onChange} />
      {!!active.length && (
        <View className="flex-row flex-wrap items-center gap-2">
          <ActiveFilters filters={active} />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onChange(withoutFilters(params))}
          >
            Clear all
          </Button>
        </View>
      )}
    </View>
  );
}
