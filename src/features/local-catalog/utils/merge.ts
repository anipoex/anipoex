import { beats, PURGE_AFTER_MS, stampOf } from "@/features/sync/utils/records";
import {
  type CatalogDoc,
  type CatalogEntry,
  isLive,
  isLocalKey,
  isOwnKey,
  type ProgressDoc,
  type ProgressEntry,
  serializeCatalog,
  serializeProgress,
  type Tombstone,
} from "./files";

type Row = CatalogEntry | Tombstone;

/** A row as a synced record: one from before stamps counts as 0. */
const asRecord = (row: Row) => ({ ...row, updatedAt: row.updatedAt ?? 0 });

const isMoved = (r: { deletedAt?: unknown; movedTo?: unknown }) =>
  r.deletedAt != null && typeof r.movedTo === "string";

type Revivable = { deletedAt?: unknown; movedTo?: unknown; revives?: unknown };

/** A live record saved over this tombstone, so it was seen and undone. */
const revived = (live: Revivable, moved: Revivable) =>
  Number(live.revives) >= Number(moved.deletedAt);

/**
 * A move beats a live record whatever the stamps, so an edit that never saw it
 * can't revive it; a save made over the tombstone itself goes by the stamps.
 */
function moveBeats(a: Revivable, b: Revivable) {
  if (isMoved(a) === isMoved(b)) return undefined;
  const [live, moved] = isMoved(a) ? [b, a] : [a, b];
  return revived(live, moved) ? undefined : isMoved(a);
}

/** Each id's `updatedAt` in the last gist read, to tell a removal apart. */
export type Seen = Record<string, number>;

/**
 * Union by id, settled as synced records are (`beats`), so a removal is a
 * tombstone that syncs and is dropped after `PURGE_AFTER_MS`. An id missing on
 * one side that `seen` has, unchanged since, was removed there without one.
 */
export function mergeCatalog(
  local: CatalogDoc,
  remote: CatalogDoc,
  seen: Seen,
  now = Date.now(),
): CatalogDoc {
  // shortcut: an empty gist catalog removes nothing, so a broken file can't
  // wipe the device's; removing every entry elsewhere then doesn't carry over.
  const removes = remote.manga.length > 0;
  const removed = (e: Row, other: Set<number>) => {
    const read = seen[e.id];
    return (
      removes &&
      !other.has(e.id) &&
      read != null &&
      stampOf(asRecord(e)) <= read
    );
  };
  const inLocal = new Set(local.manga.map((e) => e.id));
  const inRemote = new Set(remote.manga.map((e) => e.id));
  const byId = new Map<number, Row>();
  for (const e of remote.manga) if (!removed(e, inLocal)) byId.set(e.id, e);
  for (const e of local.manga) {
    if (removed(e, inRemote)) continue;
    const r = byId.get(e.id);
    if (!r || (moveBeats(e, r) ?? beats(asRecord(e), asRecord(r))))
      byId.set(e.id, e);
  }
  const old = [...byId.values()].filter(
    (e) => !isLive(e) && e.deletedAt <= now - PURGE_AFTER_MS,
  );
  // shortcut: a catalog of only old tombstones keeps them, or it would read as
  // empty and `mergeProgress` would keep the removed ids' progress.
  if (old.length < byId.size) for (const e of old) byId.delete(e.id);
  // Anime and other apps' keys are only ever the gist's.
  return {
    ...remote,
    manga: [...byId.values()].sort((a, b) => a.id - b.id),
  };
}

/** Entries changed here since the gist was last read: new, edited or removed. */
export const editedHere = (catalog: CatalogDoc, seen: Seen) =>
  catalog.manga.filter((e) => {
    const read = seen[e.id];
    return read == null || stampOf(asRecord(e)) > read;
  });

/** The `seen` to keep after reading `remote`. */
export const seenOf = (remote: CatalogDoc): Seen =>
  Object.fromEntries(remote.manga.map((e) => [e.id, stampOf(asRecord(e))]));

/**
 * Newer `updatedAt` wins, then the higher progress, then this device. Catalog
 * ids must be in `catalog`; keys of apps anipoex doesn't track come only from
 * the gist.
 */
export function mergeProgress(
  local: ProgressDoc,
  remote: ProgressDoc,
  catalog: CatalogDoc,
  now = Date.now(),
): ProgressDoc {
  const ids = new Set(catalog.manga.filter(isLive).map((e) => String(e.id)));
  // shortcut: an empty catalog keeps every key, so a broken file can't wipe
  // progress; stale keys then wait for the next sync.
  const keep = (key: string) =>
    !isLocalKey(key) || catalog.manga.length === 0 || ids.has(key);
  const manga: Record<string, ProgressEntry> = {};
  for (const [key, r] of Object.entries(remote.manga))
    if (keep(key)) manga[key] = r;
  for (const [key, l] of Object.entries(local.manga)) {
    if (!isOwnKey(key) || !keep(key)) continue;
    const r = manga[key];
    if (!r || (moveBeats(l, r) ?? newer(l, r))) manga[key] = l;
  }
  for (const [key, e] of Object.entries(manga))
    if (
      isOwnKey(key) &&
      e.deletedAt != null &&
      e.deletedAt <= now - PURGE_AFTER_MS
    )
      delete manga[key];
  return { ...remote, manga };
}

function newer(l: ProgressEntry, r: ProgressEntry) {
  if (l.updatedAt !== r.updatedAt) return l.updatedAt > r.updatedAt;
  return (l.progress ?? 0) >= (r.progress ?? 0);
}

/** Whether two catalogs write the same file, whatever their order and time. */
export const sameCatalog = (a: CatalogDoc, b: CatalogDoc) =>
  serializeCatalog({ ...a, updatedAt: 0, manga: byId(a.manga) }) ===
  serializeCatalog({ ...b, updatedAt: 0, manga: byId(b.manga) });

/** Whether two progress docs write the same file, whatever their time. */
export const sameProgress = (a: ProgressDoc, b: ProgressDoc) =>
  serializeProgress({ ...a, updatedAt: 0 }) ===
  serializeProgress({ ...b, updatedAt: 0 });

const byId = (list: Row[]) => [...list].sort((a, b) => a.id - b.id);
