import type { ExcludedRow, SourceRow } from "./split-sources";

/**
 * One entry of the sheet's flat list; a row knows only its section's ends, so
 * a reorder re-renders just the rows that reach or leave one.
 */
export type SheetItem =
  | { kind: "header"; id: "available" | "excluded" }
  | { kind: "no-sources" }
  | { kind: "available"; row: SourceRow; first: boolean; last: boolean }
  | { kind: "excluded"; row: ExcludedRow; first: boolean; last: boolean };

export const sheetItemKey = (item: SheetItem) =>
  item.kind === "no-sources"
    ? item.kind
    : `${item.kind}:${item.kind === "header" ? item.id : item.row.source.id}`;

/**
 * Both sections as one list; empty when there is nothing in either, so the
 * sheet shows its empty state instead.
 */
export function sheetItems(
  available: SourceRow[],
  excluded: ExcludedRow[],
): SheetItem[] {
  if (available.length === 0 && excluded.length === 0) return [];
  return [
    { kind: "header", id: "available" },
    ...(available.length === 0 ? [{ kind: "no-sources" } as const] : []),
    ...available.map((row, index) => ({
      kind: "available" as const,
      row,
      first: index === 0,
      last: index === available.length - 1,
    })),
    ...(excluded.length > 0
      ? [{ kind: "header", id: "excluded" } as const]
      : []),
    ...excluded.map((row, index) => ({
      kind: "excluded" as const,
      row,
      first: index === 0,
      last: index === excluded.length - 1,
    })),
  ];
}

/** `SegmentedListItem`'s index and count: its corners read only the ends. */
export const segmentOf = (first: boolean, last: boolean) => ({
  index: first ? 0 : 1,
  count: (first ? 1 : 2) + (last ? 0 : 1),
});
