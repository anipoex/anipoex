import { useValue } from "@legendapp/state/react";
import { Button } from "panelui-web/button";
import { Chip } from "panelui-web/chip";
import { Select } from "panelui-web/select";
import { View } from "react-native";
import { ActiveFilters } from "@/components/blocks/active-filters";
import { Badge } from "@/components/ui/badge";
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
        <Chip
          size="sm"
          pressed={open}
          onPressedChange={(on) => filtersOpen$.set(on)}
          aria-expanded={open}
          aria-label={count ? `Filters, ${count} set` : "Filters"}
        >
          Filters
          {count > 0 && (
            <Badge color="destructive" solid className="ms-1 min-w-4 px-1 py-0">
              {count}
            </Badge>
          )}
          <Icon
            name={open ? Icons.collapse : Icons.expand}
            size={14}
            className="ms-1"
          />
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
            shape="pill"
            className="h-6 gap-1 px-2"
            onClick={() => onChange(withoutFilters(params))}
          >
            Clear all
          </Button>
        </View>
      )}
    </View>
  );
}
