import { Typography } from "panelui-native/components/typography";
import { Chip } from "panelui-web/chip";

/** A filter narrowing the list, and how to drop it. */
export interface ActiveFilter {
  label: string;
  clear: () => void;
}

export interface ActiveFiltersProps {
  filters: ActiveFilter[];
  /** What's listed, in the caller's words ("3 extensions"); hidden if unset. */
  total?: string;
}

/** Web: removable chips, then the total; a fragment for the caller's row. */
export function ActiveFilters({ filters, total }: ActiveFiltersProps) {
  return (
    <>
      {filters.map((f) => (
        <Chip
          key={f.label}
          size="sm"
          onRemove={f.clear}
          removeLabel={`Clear ${f.label}`}
        >
          {f.label}
        </Chip>
      ))}
      {total && (
        <Typography type="body-sm" muted className="whitespace-nowrap">
          {total}
        </Typography>
      )}
    </>
  );
}
