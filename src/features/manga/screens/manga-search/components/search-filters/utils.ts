import { observable } from "@legendapp/state";
import type { ActiveFilter } from "@/components/blocks/active-filters";
import {
  RANGE_KEYS,
  RANGE_LIMITS,
  type Range,
  type RangeKey,
  type SearchParams,
  sortOf,
} from "@/features/manga/utils/search-params";
import { COUNTRY_OPTIONS, SORT_OPTIONS, STATUS_OPTIONS } from "./constants";

export const sortLabel = (params: SearchParams) =>
  SORT_OPTIONS.find((o) => o.value === sortOf(params))?.label ?? "";

/** The sorts that mean something here: Relevance needs text or For you. */
export const sortOptions = (relevance: boolean) =>
  relevance
    ? SORT_OPTIONS
    : SORT_OPTIONS.filter((o) => o.value !== "relevance");

/** "85–196 chapters", "From 2012", "Up to 50 volumes". */
export function rangeLabel(key: RangeKey, { min, max }: Range) {
  const unit = key === "years" ? "" : ` ${key}`;
  if (min != null && max != null) return `${min}–${max}${unit}`;
  if (min != null) return key === "years" ? `From ${min}` : `${min}+${unit}`;
  return key === "years" ? `Until ${max}` : `Up to ${max}${unit}`;
}

/** A range control's two ends, its limits standing for an open side. */
export const rangeEnds = (key: RangeKey, range: Range | undefined) => {
  const limits = RANGE_LIMITS[key];
  return { min: range?.min ?? limits.min, max: range?.max ?? limits.max };
};

/** The Filters panel's values that are set, each with how to clear it. */
export function activeFilters(
  params: SearchParams,
  onChange: (next: SearchParams) => void,
): ActiveFilter[] {
  const clear = (key: keyof SearchParams) => () =>
    onChange({ ...params, [key]: undefined });
  const { status, country, year } = params;
  return [
    status && {
      label: STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status,
      clear: clear("status"),
    },
    country && {
      label: COUNTRY_OPTIONS.find((o) => o.value === country)?.label ?? country,
      clear: clear("country"),
    },
    year && { label: String(year), clear: clear("year") },
    ...RANGE_KEYS.map((key) => {
      const range = params[key];
      return range && { label: rangeLabel(key, range), clear: clear(key) };
    }),
  ].filter((f): f is ActiveFilter => !!f);
}

/** Years for a Year picker, newest first: next year's announced ones too. */
export const YEARS = Array.from(
  { length: RANGE_LIMITS.years.max - RANGE_LIMITS.years.min + 1 },
  (_, i) => RANGE_LIMITS.years.max - i,
);

/** Whether the Filters sheet (native) or panel (web) is open. */
export const filtersOpen$ = observable(false);
/** The sheet's values until it closes: one search per opening, not per tap. */
export const filtersDraft$ = observable<SearchParams>({});

export function openFilters(params: SearchParams) {
  // A copy: Legend writes the draft's changes into the object it was given,
  // which would change the screen's params too and leave nothing to apply.
  filtersDraft$.set(JSON.parse(JSON.stringify(params)));
  filtersOpen$.set(true);
}

/** Closes the sheet and applies what changed, once. */
export function closeFilters(
  params: SearchParams,
  onChange: (next: SearchParams) => void,
) {
  if (!filtersOpen$.peek()) return;
  filtersOpen$.set(false);
  const draft = filtersDraft$.peek();
  if (JSON.stringify(draft) !== JSON.stringify(params)) onChange(draft);
}
