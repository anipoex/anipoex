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
} & Record<string, unknown>;

/** The catalog file; keys and fields this app doesn't know are kept. */
export type CatalogDoc = {
  updatedAt: number;
  manga: CatalogEntry[];
  anime: CatalogEntry[];
} & Record<string, unknown>;

/** A progress entry: AniList's list data plus an epoch-ms `updatedAt`. */
export type ProgressEntry = {
  updatedAt: number;
  progress?: number;
  score?: number;
} & Record<string, unknown>;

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

// The files had the app's name in front before a second app shared the gist.
const OLD_CATALOG = /-local-catalog\.json$/;
const OLD_PROGRESS = /-local-progress\.json$/;

/** Each file's name in a gist: the current one, else an old one, else new. */
export function pickFiles(names: string[]) {
  const pick = (name: string, old: RegExp) =>
    names.includes(name) ? name : (names.find((n) => old.test(n)) ?? name);
  return {
    catalog: pick(CATALOG_FILE, OLD_CATALOG),
    progress: pick(PROGRESS_FILE, OLD_PROGRESS),
  };
}

/** Whether a progress key is a catalog id rather than another app's key. */
export const isLocalKey = (key: string) => Number.isFinite(Number(key));

const asObject = (value: unknown) =>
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

/** Entries with a whole positive id and a title; a repeated id keeps the last. */
function parseEntries(list: unknown) {
  const byId = new Map<number, CatalogEntry>();
  if (!Array.isArray(list)) return [];
  for (const item of list) {
    const entry = asObject(item);
    const id = Number(entry?.id);
    const title = coerceTitle(entry?.title);
    if (!entry || !Number.isInteger(id) || id < 1 || !title) continue;
    byId.set(id, { ...entry, id, title });
  }
  return [...byId.values()];
}

/** The catalog file's text; an empty doc when missing or unreadable. */
export function parseCatalog(raw: string): CatalogDoc {
  const data = parseJson(raw);
  // The first format was a bare array of manga.
  if (Array.isArray(data))
    return { updatedAt: 0, manga: parseEntries(data), anime: [] };
  const doc = asObject(data) ?? {};
  return {
    ...doc,
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : 0,
    manga: parseEntries(doc.manga),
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
      version: 2,
      updatedAt,
      manga: manga.map(canonical),
      anime: anime.map(canonical),
      ...(sorted(rest) as object),
    },
    null,
    2,
  );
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
