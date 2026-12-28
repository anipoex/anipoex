import {
  asObject,
  type CatalogDoc,
  isLive,
  isLiveEntry,
  type ProgressDoc,
} from "./files";

type Docs = { catalog: CatalogDoc; progress: ProgressDoc };

/**
 * `docs` with catalog manga `id` linked to `series` on `site`, or unlinked when
 * null; undefined when it has no live row.
 */
export function linkManga(
  { catalog, progress }: Docs,
  id: string,
  site: string,
  series: string | null,
  now: number,
): Docs | undefined {
  const row = catalog.manga.find((e) => e.id === Number(id));
  if (!row || !isLive(row)) return undefined;
  // Kept on the row: stamping the progress entry would let a device that is
  // behind take back what another one read.
  const { [site]: _, ...others } = asObject(row.trackers) ?? {};
  const trackers = series === null ? others : { ...others, [site]: series };
  const entry = progress.manga[id];
  const { [site]: confirmed, ...rest } = asObject(entry?.trackers) ?? {};
  return {
    catalog: {
      ...catalog,
      manga: catalog.manga.map((e) =>
        e === row ? { ...row, trackers, updatedAt: now } : e,
      ),
    },
    // A match confirmed when it was added sits there and is read first.
    progress:
      confirmed === undefined
        ? progress
        : {
            ...progress,
            manga: {
              ...progress.manga,
              [id]: { ...entry, trackers: rest, updatedAt: now },
            },
          },
  };
}

/** `linkManga` for one tracked from another site, which has only an entry. */
// shortcut: stamps the whole entry, so a device that is behind can take back a
// read; keep these links in their own table once a second tracker exists.
export function linkEntry(
  { catalog, progress }: Docs,
  file: string,
  site: string,
  series: string | null,
  now: number,
): Docs | undefined {
  const entry = progress.manga[file];
  if (!entry || !isLiveEntry(entry)) return undefined;
  const { [site]: _, ...others } = asObject(entry.trackers) ?? {};
  const trackers = series === null ? others : { ...others, [site]: series };
  return {
    catalog,
    progress: {
      ...progress,
      manga: {
        ...progress.manga,
        [file]: { ...entry, trackers, updatedAt: now },
      },
    },
  };
}
