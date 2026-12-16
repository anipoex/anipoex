import {
  type MangaKey,
  parseMangaKey,
  pathSafeKey,
} from "@/features/manga/utils/manga-key";
import { fnv1a } from "@/utils/fnv";

const MAX_NAME = 120;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control chars are the point
const FORBIDDEN = /[/\\:*?"<>|\u0000-\u001f\u007f]/g;

export const chapterHash = (url: string) => fnv1a(url).padStart(8, "0");

export const downloadKey = (key: MangaKey, sourceId: string, hash: string) =>
  `${key}/${sourceId}/${hash}`;

// No ":" either: Windows refuses it in a folder name.
export const stageId = (key: string) => key.replaceAll(/[/:]/g, "-");

/** A file or folder name that every platform and cloud accepts. */
export function safeName(name: string, fallback: string) {
  let out = name
    .replace(FORBIDDEN, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  if (out.length > MAX_NAME) {
    out = out.slice(0, MAX_NAME);
    const last = out.charCodeAt(out.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);
    out = out.replace(/[. ]+$/, "");
  }
  return out || fallback;
}

export function chapterPath(
  manga: { key: MangaKey; title: string },
  source: { id: string; name: string },
  chapter: { url: string; name: string; number: number },
) {
  const fallback =
    chapter.number >= 0 ? `Chapter ${chapter.number}` : "Chapter";
  return [
    "downloads",
    `${safeName(manga.title, "Manga")} [${pathSafeKey(manga.key)}]`,
    `${safeName(source.name, "Source")} [${source.id}]`,
    `${safeName(chapter.name, fallback)} [${chapterHash(chapter.url)}].cbz`,
  ].join("/");
}

/** The content of the last `[...]` in a name. */
export function idOf(name: string) {
  return [...name.matchAll(/\[([^\]]*)\]/g)].at(-1)?.[1];
}

/** The manga a folder's [id] names, which holds its key in path-safe form. */
export const folderMangaKey = (name: string) =>
  parseMangaKey(idOf(name)?.replace("_", ":") ?? "");

/**
 * `downloads/<…[id]>/<…[id]>/<…[hash]>.cbz` and nothing else: on a case-insensitive
 * disk a root's own `Downloads` folder is `downloads/`, and its files aren't ours.
 */
export function isDownloadPath(path: string) {
  const parts = path.split("/");
  return (
    parts.length === 4 &&
    parts[0] === "downloads" &&
    !!idOf(parts[1]) &&
    !!idOf(parts[2]) &&
    parts[3].toLowerCase().endsWith(".cbz") &&
    /^[0-9a-f]{8}$/.test(idOf(parts[3]) ?? "")
  );
}

/** 1-based page file name, at least 3 digits. */
export function pageName(index: number, count: number) {
  return String(index + 1).padStart(Math.max(3, String(count).length), "0");
}

export interface StoredDownload {
  hash: string;
  paths: string[];
  local: boolean;
}

/** Files of one source folder, grouped by [hash]: a cloud's conflict copy joins its original. */
export function groupDownloads(
  dir: string,
  files: { name: string; local: boolean }[],
): StoredDownload[] {
  const groups = new Map<string, StoredDownload>();
  for (const { name, local } of files) {
    if (!name.toLowerCase().endsWith(".cbz")) continue;
    const hash = idOf(name);
    if (!hash) continue;
    const group = groups.get(hash) ?? { hash, paths: [], local: true };
    group.paths.push(`${dir}/${name}`);
    group.local &&= local;
    groups.set(hash, group);
  }
  return [...groups.values()];
}
