import { Stack } from "expo-router";
import { Icons } from "@/components/ui/icon";
import {
  filterCount,
  hasRelevance,
  sortOf,
  withRecommended,
} from "@/features/manga/utils/search-params";
import { useThemeColor } from "@/hooks/use-theme-color";
import { FORMAT_OPTIONS, RECOMMENDED_LABEL } from "./constants";
import type { SearchFiltersProps } from "./search-filters";
import { openFilters, sortLabel, sortOptions } from "./utils";

/**
 * One toolbar menu, as the manga list's. Its sections sit inline, Sort is a
 * submenu (eight in line run off the screen) and Filters opens the sheet:
 * `Stack.Toolbar` only reads its direct children.
 */
export function SearchFilters({ params, onChange }: SearchFiltersProps) {
  const primary = useThemeColor("primary");
  const sort = sortOf(params);

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu
        icon={Icons.filter}
        tintColor={
          params.recommended ||
          params.format ||
          params.genre ||
          filterCount(params)
            ? primary
            : undefined
        }
        accessibilityLabel="For you, format, sort and filters"
      >
        <Stack.Toolbar.Menu inline>
          <Stack.Toolbar.MenuAction
            icon={Icons.recommended}
            isOn={!!params.recommended}
            onPress={() =>
              onChange(withRecommended(params, !params.recommended))
            }
          >
            {RECOMMENDED_LABEL}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu inline title="Format">
          {FORMAT_OPTIONS.map(({ value, label }) => (
            <Stack.Toolbar.MenuAction
              key={label}
              isOn={params.format === value}
              onPress={() => onChange({ ...params, format: value })}
            >
              {label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        {/* No subtitle on a toolbar submenu: the title carries the choice. */}
        <Stack.Toolbar.Menu title={`Sort: ${sortLabel(params)}`}>
          {sortOptions(hasRelevance(params)).map(({ value, label }) => (
            <Stack.Toolbar.MenuAction
              key={value}
              isOn={sort === value}
              onPress={() => onChange({ ...params, sort: value })}
            >
              {label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu inline>
          <Stack.Toolbar.MenuAction
            icon={Icons.filter}
            onPress={() => openFilters(params)}
          >
            {filterCount(params)
              ? `Filters · ${filterCount(params)}`
              : "Filters"}
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        {params.genre && (
          // A genre comes from Home: unchecking it is the way to drop it.
          <Stack.Toolbar.Menu inline title="Genre">
            <Stack.Toolbar.MenuAction
              isOn
              onPress={() => onChange({ ...params, genre: undefined })}
            >
              {params.genre}
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        )}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}
