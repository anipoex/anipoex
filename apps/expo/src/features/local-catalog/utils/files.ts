import { PARALLEL } from "@/features/trackers/definitions";

/**
 * The shared gist's two files, in the format an open-source media app's
 * extension writes, so either app can write last and the other reads it back.
 * @see https://docs.github.com/en/rest/gists/gists
 */

/** A catalog entry: AniList's media shape plus an epoch-ms `updatedAt`. */
export type CatalogEntry = {
  id: number;
  title: Record<string, string | undefined>;
  updatedAt?: number;
  deletedAt?: undefined;
} & Record<string, unknown>;

/** A removed entry, with a synced record's fields, so the removal syncs. */
export type Tombstone = {
  id: number;
  updatedAt: number;
  deletedAt: number;
  /** The key the manga moved to, when it was moved rather than deleted. */
  movedTo?: string;
} & Record<string, unknown>;

export const isLive = (row: CatalogEntry | Tombstone): row is CatalogEntry =>
  row.deletedAt == null;

/** The catalog file; keys and fields this app doesn't know are kept. */
export type CatalogDoc = {
  updatedAt: number;
  manga: (CatalogEntry | Tombstone)[];
  anime: CatalogEntry[];
} & Record<string, unknown>;

/**
 * A progress entry: AniList's list data plus an epoch-ms `updatedAt`. A
 * tracker key's entry that moved is a tombstone: `deletedAt` and `movedTo`.
 */
export type ProgressEntry = {
  updatedAt: number;
  progress?: number;
  score?: number;
  deletedAt?: number;
  movedTo?: string;
} & Record<string, unknown>;

export const isLiveEntry = (
  entry: ProgressEntry | undefined,
): entry is ProgressEntry => !!entry && entry.deletedAt == null;

/**
 * The progress file. A numeric key is a catalog id; any other key is another
 * app's (`<source>:<id>`), kept as it is.
 */
export type ProgressDoc = {
  version: number;
  updatedAt: number;
  manga: Record<string, ProgressEntry>;
  anime: Record<string, ProgressEntry>;
} & Record<string, unknown>;

export const CATALOG_FILE = "local-catalog.json";
export const PROGRESS_FILE = "local-catalog-progress.json";

/**
 * The file formats this app writes. Only a breaking change bumps one, so a
 * file at a higher version is read but never written over.
 */
export const CATALOG_VERSION = 2;
export const PROGRESS_VERSION = 1;

/** Catalog ids are below 2^40, as the extension makes them. */
const LOCAL_ID_RANGE = 2 ** 40;

/**
 * A random id no entry, tombstone or progress key holds: ids made on two
 * devices offline don't collide, and a removed one isn't handed out again.
 * The extension's catalog manager makes its ids the same way.
 */
export function newLocalId(
  catalog?: CatalogDoc,
  progress?: ProgressDoc,
  rand = Math.random,
) {
  const taken = new Set<number>(catalog?.manga.map((e) => e.id));
  for (const key of Object.keys(progress?.manga ?? {})) taken.add(Number(key));
  for (;;) {
    const id = 1 + Math.floor(rand() * (LOCAL_ID_RANGE - 1));
    if (!taken.has(id)) return id;
  }
}

/** Whether a progress key is a catalog id rather than another app's key. */
export const isLocalKey = (key: string) => Number.isFinite(Number(key));

/** Trackers whose `<source>:<id>` entries anipoex saves in the progress file. */
export const TRACKED_SOURCES: readonly string[] = PARALLEL.map((t) => t.id);

/** Whether anipoex writes this progress key: a catalog id or a tracked one. */
export const isOwnKey = (key: string) =>
  isLocalKey(key) || TRACKED_SOURCES.includes(key.split(":")[0] ?? "");

export const asObject = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;

const parseJson = (raw: string) => {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
};

function coerceTitle(title: unknown): CatalogEntry["title"] | undefined {
  if (typeof title === "string") {
    const t = title.trim();
    return t ? { userPreferred: t, english: t } : undefined;
  }
  const t = asObject(title) as CatalogEntry["title"] | undefined;
  const preferred = t && (t.userPreferred || t.english || t.romaji || t.native);
  return typeof preferred === "string" && preferred.trim()
    ? { ...t, userPreferred: preferred }
    : undefined;
}

/** A row with a whole positive id and a title, as the file holds it. */
function parseRow(item: unknown): CatalogEntry | undefined {
  const { deletedAt: _, ...entry } = asObject(item) ?? {};
  const id = Number(entry.id);
  const title = coerceTitle(entry.title);
  if (!Number.isInteger(id) || id < 1 || !title) return;
  return { ...entry, id, title };
}

/** Entries with a whole positive id and a title; a repeated id keeps the last. */
function parseEntries(list: unknown) {
  const byId = new Map<number, CatalogEntry>();
  for (const item of Array.isArray(list) ? list : []) {
    const row = parseRow(item);
    if (row) byId.set(row.id, row);
  }
  return [...byId.values()];
}

/** The manga entries and the tombstones of those removed; the last of an id wins. */
function parseManga(list: unknown) {
  const byId = new Map<number, CatalogEntry | Tombstone>();
  for (const item of Array.isArray(list) ? list : []) {
    const { deletedAt, updatedAt, ...rest } = asObject(item) ?? {};
    const id = Number(rest.id);
    if (Number.isInteger(id) && id >= 1 && Number.isFinite(deletedAt)) {
      const removed = deletedAt as number;
      const stamp = Number.isFinite(updatedAt)
        ? (updatedAt as number)
        : removed;
      byId.set(id, { ...rest, id, updatedAt: stamp, deletedAt: removed });
      continue;
    }
    const row = parseRow(item);
    if (row) byId.set(row.id, row);
  }
  return [...byId.values()];
}

/** The catalog file's text; an empty doc when missing or unreadable. */
export function parseCatalog(raw: string): CatalogDoc {
  const data = parseJson(raw);
  // The first format was a bare array of manga.
  if (Array.isArray(data))
    return { updatedAt: 0, manga: parseManga(data), anime: [] };
  const doc = asObject(data) ?? {};
  return {
    ...doc,
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : 0,
    manga: parseManga(doc.manga),
    anime: parseEntries(doc.anime),
  };
}

function parseProgressEntries(value: unknown) {
  const out: Record<string, ProgressEntry> = {};
  for (const [key, item] of Object.entries(asObject(value) ?? {})) {
    const entry = asObject(item);
    if (!entry) continue;
    // Older files kept the score as `scoreRaw`; 0 there means no score.
    const { scoreRaw, ...rest } = entry;
    if (scoreRaw != null && Number(scoreRaw) > 0 && rest.score == null)
      rest.score = scoreRaw;
    out[key] = {
      ...rest,
      updatedAt: typeof rest.updatedAt === "number" ? rest.updatedAt : 0,
    };
  }
  return out;
}

/** The progress file's text; an empty doc when missing or unreadable. */
export function parseProgress(raw: string): ProgressDoc {
  const doc = asObject(parseJson(raw)) ?? {};
  return {
    ...doc,
    version: typeof doc.version === "number" ? doc.version : 1,
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : 0,
    manga: parseProgressEntries(doc.manga),
    anime: parseProgressEntries(doc.anime),
  };
}

/** `id` and `title` first, the rest sorted, nulls dropped, at every depth. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  const obj = asObject(value);
  if (!obj) return value;
  const head = ["id", "title"].filter((k) => k in obj);
  const rest = Object.keys(obj)
    .filter((k) => !head.includes(k))
    .sort();
  const out: Record<string, unknown> = {};
  for (const k of [...head, ...rest])
    if (obj[k] != null) out[k] = canonical(obj[k]);
  return out;
}

/** Sorted keys at every depth, nulls dropped. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  const obj = asObject(value);
  if (!obj) return value;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(obj).sort())
    if (obj[k] != null) out[k] = sorted(obj[k]);
  return out;
}

/** Catalog ids ascending, then other apps' keys in string order. */
function compareProgressKeys(a: string, b: string) {
  const aLocal = isLocalKey(a);
  const bLocal = isLocalKey(b);
  if (aLocal && bLocal) return Number(a) - Number(b);
  if (aLocal !== bLocal) return aLocal ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function serializeProgressEntries(map: Record<string, ProgressEntry>) {
  const out: Record<string, Record<string, unknown>> = {};
  for (const key of Object.keys(map).sort(compareProgressKeys)) {
    const entry: Record<string, unknown> = {};
    // A score of 0 is AniList's "no score".
    for (const [k, v] of Object.entries(sorted(map[key]) as object))
      if (!(k === "score" && Number(v) === 0)) entry[k] = v;
    out[key] = entry;
  }
  return out;
}

/**
 * The catalog file as the extension writes it, byte for byte: GitHub makes a
 * new revision for any change, key order included.
 */
export function serializeCatalog(doc: CatalogDoc) {
  const { version: _, updatedAt, manga, anime, ...rest } = doc;
  return JSON.stringify(
    {
      version: CATALOG_VERSION,
      updatedAt,
      manga: manga.map(canonical),
      anime: anime.map(canonical),
      ...(sorted(rest) as object),
    },
    null,
    2,
  );
}

/**
 * The catalog file's `raw` text with `rows` in place of their ids, in id
 * order, and every other row as the file has it, those this app can't read
 * included: a write changes only what this device changed.
 */
export function patchCatalog(
  raw: string,
  rows: (CatalogEntry | Tombstone)[],
  updatedAt: number,
) {
  const data = parseJson(raw);
  const doc = Array.isArray(data) ? { manga: data } : (asObject(data) ?? {});
  const idOf = (item: unknown) => Number(asObject(item)?.id);
  let manga: unknown[] = Array.isArray(doc.manga) ? doc.manga : [];
  for (const row of rows) {
    manga = manga.filter((item) => idOf(item) !== row.id);
    const at = manga.findIndex((item) => idOf(item) > row.id);
    manga.splice(at < 0 ? manga.length : at, 0, canonical(row));
  }
  // The extension's order for its four keys; any other key follows them.
  const out: Record<string, unknown> = {
    version: CATALOG_VERSION,
    updatedAt,
    manga,
    anime: [],
    ...doc,
  };
  out.updatedAt = updatedAt;
  out.manga = manga;
  return JSON.stringify(out, null, 2);
}

/** The progress file as the extension writes it; see `serializeCatalog`. */
export function serializeProgress(doc: ProgressDoc) {
  const { version, updatedAt, manga, anime, ...rest } = doc;
  return JSON.stringify(
    {
      version,
      updatedAt,
      manga: serializeProgressEntries(manga),
      anime: serializeProgressEntries(anime),
      ...(sorted(rest) as object),
    },
    null,
    2,
  );
}

const versionOf = (doc: Record<string, unknown>) =>
  typeof doc.version === "number" ? doc.version : 0;

/** The gist's files a newer app's format wrote, which this app only reads. */
export const newerFiles = (catalog: CatalogDoc, progress: ProgressDoc) => [
  ...(versionOf(catalog) > CATALOG_VERSION ? [CATALOG_FILE] : []),
  ...(versionOf(progress) > PROGRESS_VERSION ? [PROGRESS_FILE] : []),
];
