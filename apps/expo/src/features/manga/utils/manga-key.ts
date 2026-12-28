/** Where a manga's record lives: a tracker or the local catalog. */
export const MANGA_SOURCES = [
  "anilist",
  "local",
  "myanimelist",
  "mangaupdates",
] as const;

export type MangaSource = (typeof MANGA_SOURCES)[number];

/** An AniList manga's key: its id, as stored keys have always been. */
export type AnilistKey = `${number}`;

/** Any other manga's key: its source and its id there. */
export type SourceKey = `${Exclude<MangaSource, "anilist">}:${string}`;

/** One manga anywhere: the key of every per-manga table, route and save. */
export type MangaKey = AnilistKey | SourceKey;

// Up to 10 digits, so the id reads back as the same number.
const ANILIST_ID = /^[1-9]\d{0,9}$/;
// Ids end up in paths and folder names: no separators, no dot at either end.
const SOURCE_ID = /^[\w-]+(?:\.[\w-]+)*$/;

/** The key of a manga from its source and its id there. */
export function mangaKey(source: "anilist", id: number): AnilistKey;
export function mangaKey(
  source: Exclude<MangaSource, "anilist">,
  id: string,
): SourceKey;
export function mangaKey(source: MangaSource, id: number | string): MangaKey {
  const key = routeMangaKey(source, String(id));
  if (!key) throw new Error(`Not a ${source} id: ${id}`);
  return key;
}

const isSource = (source: string): source is MangaSource =>
  (MANGA_SOURCES as readonly string[]).includes(source);

/** Checks a key read from storage, a link or anything else untyped. */
export function parseMangaKey(raw: string): MangaKey | null {
  if (ANILIST_ID.test(raw)) return raw as AnilistKey;
  const colon = raw.indexOf(":");
  const source = raw.slice(0, colon);
  return colon > 0 &&
    source !== "anilist" &&
    isSource(source) &&
    SOURCE_ID.test(raw.slice(colon + 1))
    ? (raw as SourceKey)
    : null;
}

/** The key a route's `source` and `id` params name, if they're valid. */
export function routeMangaKey(source: string, id: string) {
  if (source !== "anilist") return parseMangaKey(`${source}:${id}`);
  return ANILIST_ID.test(id) ? (id as AnilistKey) : null;
}

/** A key's source and id, which are also its route's params. */
export function keyParts(key: MangaKey): { source: MangaSource; id: string } {
  const colon = key.indexOf(":");
  return colon < 0
    ? { source: "anilist", id: key }
    : { source: key.slice(0, colon) as MangaSource, id: key.slice(colon + 1) };
}

/** The AniList id of an AniList key: the only way from a key to AniList. */
export const anilistIdOf = (key: MangaKey) =>
  ANILIST_ID.test(key) ? Number(key) : null;

/** The manga's detail path, or a page under it (`reader`, `sources`). */
export function mangaHref(key: MangaKey, rest?: string) {
  const { source, id } = keyParts(key);
  return `/manga/${source}/${id}${rest ? `/${rest}` : ""}` as const;
}

/** The manga's deep link, for notifications and Live Activities. */
export const mangaLink = (key: MangaKey) => `anipoex:/${mangaHref(key)}`;

/** The key as a folder name: Windows and SAF refuse a colon. */
export const pathSafeKey = (key: MangaKey) => key.replace(":", "_");

/** A path from before keys (`/manga/123/reader`) under its keyed route. */
export const upgradeMangaPath = (path: string) =>
  path.replace(/^\/manga\/(\d+)(?=[/?#]|$)/, "/manga/anilist/$1");
