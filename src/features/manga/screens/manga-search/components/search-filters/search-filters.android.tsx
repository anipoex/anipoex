import {
  AssistChip,
  Column,
  FilterChip,
  LazyRow,
} from "@expo/ui/jetpack-compose";
import { semantics } from "@expo/ui/jetpack-compose/modifiers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import {
  filterCount,
  withRecommended,
} from "@/features/manga/utils/search-params";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { FORMAT_OPTIONS, RECOMMENDED_LABEL } from "./constants";
import { useSortMenuItems } from "./hooks/use-sort-menu-items";
import type { SearchFiltersProps } from "./search-filters";
import { activeFilters, openFilters, sortLabel } from "./utils";

/**
 * M3 filter chips for For you and the formats, assist chips for Filters and
 * the sort menu; below, a chip for the genre and each filter set, which
 * clears it. Renders in a `Host`; the Filters sheet sits beside the grid.
 */
export function SearchFilters({ params, onChange }: SearchFiltersProps) {
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const count = filterCount(params);
  const sortItems = useSortMenuItems(params, onChange);
  const removable = [
    ...(params.genre
      ? [
          {
            label: params.genre,
            clear: () => onChange({ ...params, genre: undefined }),
          },
        ]
      : []),
    ...activeFilters(params, onChange),
  ];

  const padding = { start: GUTTER + insets.left, end: GUTTER + insets.right };

  return (
    <Column verticalArrangement={{ spacedBy: 8 }}>
      <LazyRow
        verticalAlignment="center"
        horizontalArrangement={{ spacedBy: 8 }}
        contentPadding={padding}
      >
        <FilterChip
          selected={!!params.recommended}
          onClick={() => onChange(withRecommended(params, !params.recommended))}
        >
          <FilterChip.LeadingIcon>
            <Icon
              name={params.recommended ? Icons.check : Icons.recommended}
              size={18}
              color="inherit"
            />
          </FilterChip.LeadingIcon>
          <FilterChip.Label>
            <Text style={{ typography: "labelLarge" }}>
              {RECOMMENDED_LABEL}
            </Text>
          </FilterChip.Label>
        </FilterChip>
        {FORMAT_OPTIONS.map(({ value, label }) => {
          const selected = params.format === value;
          return (
            <FilterChip
              key={label}
              selected={selected}
              onClick={() => onChange({ ...params, format: value })}
            >
              {selected && (
                <FilterChip.LeadingIcon>
                  <Icon name={Icons.check} size={18} color="inherit" />
                </FilterChip.LeadingIcon>
              )}
              <FilterChip.Label>
                <Text style={{ typography: "labelLarge" }}>{label}</Text>
              </FilterChip.Label>
            </FilterChip>
          );
        })}
        {/* A button, not a toggle: it opens the sheet. Tinted and checked
            while filters are set, as the format chips. */}
        <AssistChip
          onClick={() => openFilters(params)}
          colors={
            count
              ? {
                  containerColor: m3.secondaryContainer,
                  labelColor: m3.onSecondaryContainer,
                  leadingIconContentColor: m3.onSecondaryContainer,
                }
              : undefined
          }
          border={count ? { width: 0 } : undefined}
          modifiers={[
            semantics({
              contentDescription: count ? `Filters, ${count} set` : "Filters",
            }),
          ]}
        >
          <AssistChip.LeadingIcon>
            <Icon
              name={count ? Icons.check : Icons.filter}
              size={18}
              color="inherit"
            />
          </AssistChip.LeadingIcon>
          <AssistChip.Label>
            <Text style={{ typography: "labelLarge" }}>
              {count ? `Filters · ${count}` : "Filters"}
            </Text>
          </AssistChip.Label>
        </AssistChip>
        <Menu items={sortItems}>
          <SortChip label={sortLabel(params)} />
        </Menu>
      </LazyRow>
      {/* Their own row, so they never sit off screen past Sort. */}
      {removable.length > 0 && (
        <LazyRow
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          contentPadding={padding}
        >
          {removable.map(({ label, clear }) => (
            // Not an InputChip: it is a selectable chip, so TalkBack read a
            // checked state beside "Remove".
            <AssistChip
              key={label}
              onClick={clear}
              colors={{
                containerColor: m3.secondaryContainer,
                labelColor: m3.onSecondaryContainer,
                trailingIconContentColor: m3.onSecondaryContainer,
              }}
              border={{ width: 0 }}
              modifiers={[semantics({ contentDescription: `Remove ${label}` })]}
            >
              <AssistChip.Label>
                <Text style={{ typography: "labelLarge" }}>{label}</Text>
              </AssistChip.Label>
              <AssistChip.TrailingIcon>
                <Icon name={Icons.close} size={18} color="inherit" />
              </AssistChip.TrailingIcon>
            </AssistChip>
          ))}
        </LazyRow>
      )}
    </Column>
  );
}

// The menu hands its opener in as `onPress`.
function SortChip({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <AssistChip
      onClick={onPress}
      modifiers={[semantics({ contentDescription: `Sort: ${label}` })]}
    >
      <AssistChip.Label>
        <Text style={{ typography: "labelLarge" }}>{label}</Text>
      </AssistChip.Label>
      <AssistChip.TrailingIcon>
        <Icon name={Icons.chevronDown} size={18} color="inherit" />
      </AssistChip.TrailingIcon>
    </AssistChip>
  );
}
