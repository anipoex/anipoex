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
 * Sections sit inline, since `Stack.Toolbar` only reads its direct children;
 * Sort is a submenu, since eight in line run off the screen. Filters open a
 * sheet, so they get a button of their own.
 */
export function SearchFilters({ params, onChange }: SearchFiltersProps) {
  const primary = useThemeColor("primary");
  const sort = sortOf(params);
  const filters = filterCount(params);

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu
        icon={Icons.more}
        tintColor={
          params.recommended || params.format || params.genre
            ? primary
            : undefined
        }
        accessibilityLabel="For you, format and sort"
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
      <Stack.Toolbar.Button
        icon={Icons.filter}
        tintColor={filters ? primary : undefined}
        onPress={() => openFilters(params)}
        accessibilityLabel={filters ? `Filters, ${filters} on` : "Filters"}
      />
    </Stack.Toolbar>
  );
}
