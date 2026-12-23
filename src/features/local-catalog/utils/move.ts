import {
  anilistIdOf,
  keyParts,
  type MangaKey,
} from "@/features/manga/utils/manga-key";
import {
  asObject,
  type CatalogDoc,
  isLive,
  isLiveEntry,
  type ProgressDoc,
  type ProgressEntry,
} from "./files";

type Docs = { catalog: CatalogDoc; progress: ProgressDoc };

/** Which side's list data a move keeps when the target has its own. */
export type MoveKeep = "from" | "to";

const tombstoneFields = (now: number, to: MangaKey) => ({
  updatedAt: now,
  deletedAt: now,
  movedTo: to,
});

/**
 * `docs` with `from`'s list data under `to` (AniList keeps its own) and `from`
 * a tombstone pointing there; undefined when nothing live is at `from`.
 */
export function moveEntry(
  docs: Docs,
  from: MangaKey,
  to: MangaKey,
  now: number,
  keep: MoveKeep = "from",
): Docs | undefined {
  const { source, id } = keyParts(from);
  const local = source === "local";
  const file = local ? id : from;
  const row = local
    ? docs.catalog.manga.find((e) => e.id === Number(id))
    : undefined;
  const entry = docs.progress.manga[file];
  if (local ? !row || !isLive(row) : !isLiveEntry(entry)) return undefined;
  const manga: Record<string, ProgressEntry> = { ...docs.progress.manga };
  if (local) delete manga[file];
  else manga[file] = tombstoneFields(now, to);
  if (anilistIdOf(to) == null) {
    const prior = manga[to];
    const target = isLiveEntry(prior) ? prior : undefined;
    const kept = keep === "to" && target ? target : entry;
    if (kept) {
      const { deletedAt: _d, movedTo: _m, ...rest } = kept;
      const { source: site, id: siteId } = keyParts(to);
      manga[to] = {
        ...rest,
        trackers: {
          ...asObject(entry?.trackers),
          ...asObject(target?.trackers),
          [site]: siteId,
        },
        updatedAt: now,
        ...(prior?.deletedAt != null && { revives: prior.deletedAt }),
      };
    }
  }
  return {
    catalog: local
      ? {
          ...docs.catalog,
          manga: docs.catalog.manga.map((e) =>
            e.id === Number(id) ? { id: e.id, ...tombstoneFields(now, to) } : e,
          ),
        }
      : docs.catalog,
    progress: { ...docs.progress, manga },
  };
}
