import {
  type CatalogDoc,
  type CatalogEntry,
  isLive,
  type ProgressDoc,
  type ProgressEntry,
  type Tombstone,
} from "./files";

type Docs = { catalog: CatalogDoc; progress: ProgressDoc };

/** What a delete took away, for its Undo. */
export type Removed = { row: CatalogEntry; progress?: ProgressEntry };

const withRow = (catalog: CatalogDoc, row: CatalogEntry | Tombstone) => ({
  ...catalog,
  manga: catalog.manga.map((e) => (e.id === row.id ? row : e)),
});

/** `docs` with `entry` in its row's place; its progress entry stays. */
export const editManga = (docs: Docs, entry: CatalogEntry): Docs => ({
  ...docs,
  catalog: withRow(docs.catalog, entry),
});

/** A tombstone in the row's place and its progress entry gone. */
export function deleteManga(docs: Docs, id: number, now: number) {
  const row = docs.catalog.manga.find((e) => e.id === id);
  if (!row || !isLive(row)) return undefined;
  const { [String(id)]: progress, ...manga } = docs.progress.manga;
  return {
    catalog: withRow(docs.catalog, { id, updatedAt: now, deletedAt: now }),
    progress: { ...docs.progress, manga },
    removed: { row, progress } as Removed,
  };
}

/** The deleted manga back, stamped `now`; undefined once its row is live. */
export function restoreManga(
  docs: Docs,
  { row, progress }: Removed,
  now: number,
): Docs | undefined {
  const current = docs.catalog.manga.find((e) => e.id === row.id);
  if (current && isLive(current)) return undefined;
  return {
    catalog: current
      ? withRow(docs.catalog, { ...row, updatedAt: now })
      : {
          ...docs.catalog,
          manga: [...docs.catalog.manga, { ...row, updatedAt: now }],
        },
    progress: progress
      ? {
          ...docs.progress,
          manga: {
            ...docs.progress.manga,
            [row.id]: { ...progress, updatedAt: now },
          },
        }
      : docs.progress,
  };
}
