import { batch, type Observable, type ObservableParam } from "@legendapp/state";
import { fnv1a } from "@/utils/fnv";
import {
  localRecords,
  mergeRecords,
  PURGE_AFTER_MS,
  purge,
  type Records,
  type Stamp,
  type SyncRecord,
  valueAt,
} from "./records";
import {
  type DeviceKind,
  parseSyncFile,
  SYNC_FORMAT,
  serializeSyncFile,
  syncFileName,
} from "./sync-file";
import { applying, type SyncTable } from "./watch-table";

/** Where the files live: a gist or a folder, behind the same calls. */
export interface SyncTarget {
  /** Every file name on the target. */
  list(): Promise<string[]>;
  /** A file's text; undefined when it is gone. */
  read(name: string): Promise<string | undefined>;
  /** Writes these files, each whole, in one go when the target can. */
  write(files: Record<string, string>): Promise<void>;
  remove(names: string[]): Promise<void>;
}

export interface SyncTablesOptions {
  tables: SyncTable[];
  meta$: Observable<Record<string, Record<string, Stamp>>>;
  /** Per table, the hash of the file this device last wrote. */
  pushed$: Observable<Record<string, string> | undefined>;
  device: string;
  /** Written in this device's files, so others can name it. */
  deviceName?: string;
  /** Written in this device's files, for its icon on the others. */
  deviceKind?: DeviceKind;
  target: SyncTarget;
  now?: () => number;
}

/** A device whose files are on the target, and its latest stamp there. */
export interface SyncDevice {
  id: string;
  name?: string;
  kind?: DeviceKind;
  lastChange: number;
  /** Its files' oldest format: below `SYNC_FORMAT`, an older build. */
  format?: number;
}

type Node = ObservableParam & Record<string, ObservableParam>;

const without = (
  records: Records,
  drop: (record: SyncRecord, key: string) => boolean,
): Records =>
  Object.fromEntries(
    Object.entries(records).filter(([key, record]) => !drop(record, key)),
  );

const nodeAt = (obs$: ObservableParam, key: string): ObservableParam =>
  key === ""
    ? obs$
    : key.split("/").reduce((node, part) => (node as Node)[part], obs$);

/**
 * Writes the records that won over this device's into the store and takes
 * their stamps; resolves to how many changed the store.
 */
function apply(
  table: SyncTable,
  merged: Records,
  local: Records,
  stamps$: Observable<Record<string, Stamp>>,
) {
  const root = table.obs$.peek();
  let changed = 0;
  for (const [key, record] of Object.entries(merged)) {
    if (record === local[key]) continue;
    const { value, ...stamp } = record;
    stamps$[key].set(stamp);
    const current = valueAt(root, key);
    if (record.deletedAt != null) {
      if (current === undefined) continue;
      nodeAt(table.obs$, key).delete();
    } else if (JSON.stringify(current) !== JSON.stringify(value)) {
      // Parsed fresh from the file, so no one else holds this object.
      nodeAt(table.obs$, key).set(value);
    } else continue;
    changed++;
  }
  // A store shape another build wrote is read as this build reads its own.
  if (changed && table.normalize) {
    table.obs$.set(table.normalize(table.obs$.peek()));
  }
  return changed;
}

/**
 * What this device's file holds: where a record kept here won, the newest
 * shared one instead, so a removal it outlived stays published.
 */
function published(
  kept: Records,
  shared: Records,
  isLocal: (record: SyncRecord) => boolean,
  stamps: Record<string, Stamp>,
) {
  return Object.fromEntries(
    Object.entries(kept).flatMap(([key, record]) => {
      if (!isLocal(record) && !stamps[key]?.local) return [[key, record]];
      return key in shared ? [[key, shared[key]]] : [];
    }),
  );
}

/**
 * Resolves to how many records it changed in this device's stores, and the
 * devices whose files it read.
 */
export async function syncTables({
  tables,
  meta$,
  pushed$,
  device,
  deviceName,
  deviceKind,
  target,
  now = Date.now,
}: SyncTablesOptions) {
  const names = await target.list();
  const out: Record<string, string> = {};
  const hashes: Record<string, string> = {};
  const devices = new Map<string, SyncDevice>();
  let pulled = 0;

  for (const table of tables) {
    const prefix = `anipoex-${table.name}.`;
    const texts = await Promise.all(
      names
        .filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
        .map((name) => target.read(name)),
    );
    const isLocal = (record: SyncRecord) =>
      record.value !== undefined && !!table.local?.(record.value);
    // A file from a build that published local records still holds some.
    const remote = texts.flatMap((text) => {
      const file = text && parseSyncFile(text, table.name);
      return file ? [{ ...file, records: without(file.records, isLocal) }] : [];
    });
    for (const file of remote) {
      const seen = devices.get(file.device);
      const latest = Math.max(
        seen?.lastChange ?? 0,
        ...Object.values(file.records).map((r) => r.deletedAt ?? r.updatedAt),
      );
      devices.set(file.device, {
        id: file.device,
        name: file.name,
        kind: file.kind,
        lastChange: latest,
        format: Math.min(seen?.format ?? file.format, file.format),
      });
    }

    const stamps = meta$[table.name].peek() ?? {};
    const mine = localRecords(
      table.obs$.peek(),
      table.depth,
      stamps,
      table.synced,
    );
    // Only a live record: a removal (a tombstone) leaves nothing to yield to.
    const elsewhere = new Set(
      remote.flatMap((f) =>
        Object.entries(f.records)
          .filter(([, record]) => record.deletedAt == null)
          .map(([key]) => key),
      ),
    );
    const local = table.localYields
      ? without(mine, (record, key) => isLocal(record) && elsewhere.has(key))
      : mine;
    const merged = mergeRecords(local, remote);
    if (table.prune) {
      const at = now();
      for (const [key, record] of Object.entries(merged))
        if (record.deletedAt == null && table.prune(key, record.value))
          merged[key] = { updatedAt: at, deletedAt: at };
    }
    const kept = purge(merged, now(), table.purgeAfterMs);
    const shared = purge(mergeRecords({}, remote), now(), table.purgeAfterMs);

    applying.current = true;
    try {
      batch(() => {
        pulled += apply(table, merged, local, meta$[table.name]);
        for (const key of Object.keys(merged)) {
          if (!(key in kept)) meta$[table.name][key].delete();
        }
      });
    } finally {
      applying.current = false;
    }

    const stampsNow = meta$[table.name].peek() ?? {};
    const text = serializeSyncFile({
      format: SYNC_FORMAT,
      device,
      ...(deviceName && { name: deviceName }),
      ...(deviceKind && { kind: deviceKind }),
      table: table.name,
      records: published(kept, shared, isLocal, stampsNow),
    });
    const h = fnv1a(text);
    const name = syncFileName(table.name, device);
    // A file gone from the target (a new gist) is written even if unchanged.
    if (h !== pushed$[table.name].peek() || !names.includes(name)) {
      out[name] = text;
      hashes[table.name] = h;
    }
  }

  if (Object.keys(out).length) await target.write(out);
  // Only a write that landed counts as pushed; a failed one is retried whole.
  for (const [name, h] of Object.entries(hashes)) pushed$[name].set(h);
  return { pulled, devices: [...devices.values()] };
}

/**
 * Takes a leaving device's files only when nothing is lost: every record in
 * them is already, as new or newer, in another device's file.
 */
export async function retireDevice({
  tables,
  device,
  target,
  now = Date.now,
}: Pick<SyncTablesOptions, "tables" | "device" | "target" | "now">) {
  const names = await target.list();
  const own = new Set(tables.map((table) => syncFileName(table.name, device)));
  for (const table of tables) {
    const prefix = `anipoex-${table.name}.`;
    const files = (
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name.endsWith(".json"))
          .map(async (name) => {
            const text = await target.read(name);
            return text ? parseSyncFile(text, table.name) : undefined;
          }),
      )
    ).filter((file) => file !== undefined);
    const mine = files.find((file) => file.device === device);
    const rest = files.filter((file) => file.device !== device);
    // No other device on the target: no one to lose anything, and the data
    // stays on this one.
    if (!mine || !rest.length) continue;
    const others = mergeRecords({}, rest);
    const purged = now() - (table.purgeAfterMs ?? PURGE_AFTER_MS);
    const carried = Object.entries(mine.records).every(([key, record]) => {
      // Every device has applied a removal this old and may have dropped it.
      if (record.deletedAt != null && record.deletedAt <= purged) return true;
      const other = others[key];
      if (other === undefined) return false;
      // The others' record must win the merge, ties included.
      const merged = mergeRecords({ [key]: record }, [
        { device: "", records: { [key]: other } },
      ]);
      return merged[key] === other;
    });
    if (!carried) return false;
  }
  await target.remove(names.filter((name) => own.has(name)));
  return true;
}
