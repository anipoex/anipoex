import type { QueuedDownload } from "@/features/downloads/state/download-queue";
import { downloadKey, idOf } from "@/features/downloads/utils/paths";
import {
  anilistIdOf,
  type MangaKey,
  mangaKey,
  parseMangaKey,
  pathSafeKey,
} from "@/features/manga/utils/manga-key";
import { asObject, type CatalogDoc, type ProgressDoc } from "./files";

/** One move: the manga's old key and the one it now lives under. */
export type Move = { from: MangaKey; to: MangaKey };

/**
 * The record for `to` once `from`'s comes along: what `to` has stays, per
 * source in a `nested` table.
 */
export function movedRecord(from: unknown, to: unknown, nested: boolean) {
  if (!nested) return to ?? from;
  return { ...asObject(from), ...asObject(to) };
}

/**
 * `from`'s queue entries under `to`, by old key; one `to` already has queued
 * or downloaded only drops.
 */
export function movedQueue(
  queue: Record<string, QueuedDownload>,
  downloaded: Record<string, Record<string, unknown>>,
  from: MangaKey,
  to: MangaKey,
) {
  const id = anilistIdOf(to);
  return Object.entries(queue).flatMap(
    ([key, entry]): [string, QueuedDownload | undefined][] => {
      if (entry.manga.key !== from) return [];
      const hash = key.split("/").at(-1) ?? "";
      const next = downloadKey(to, entry.source.id, hash);
      if (next in queue || downloaded[`${to}/${entry.source.id}`]?.[hash])
        return [[key, undefined]];
      const moved: QueuedDownload = {
        ...entry,
        key: next,
        manga: { ...entry.manga, key: to, ...(id != null && { id }) },
      };
      return [[key, moved]];
    },
  );
}

/** A file's path with its manga folder named for `to`; undefined if not `from`'s. */
export function movedPath(path: string, from: MangaKey, to: MangaKey) {
  const [root, manga = "", ...rest] = path.split("/");
  if (idOf(manga) !== pathSafeKey(from)) return undefined;
  const at = manga.lastIndexOf(`[${pathSafeKey(from)}]`);
  return [root, `${manga.slice(0, at)}[${pathSafeKey(to)}]`, ...rest].join("/");
}

/** Every move the files record: moved rows, then moved tracker keys. */
export function movesOf(catalog: CatalogDoc, progress: ProgressDoc): Move[] {
  const out: Move[] = [];
  const add = (from: MangaKey | null, movedTo: unknown) => {
    const to = typeof movedTo === "string" && parseMangaKey(movedTo);
    if (from && to) out.push({ from, to });
  };
  for (const row of catalog.manga)
    if (row.deletedAt != null)
      add(mangaKey("local", String(row.id)), row.movedTo);
  for (const [key, entry] of Object.entries(progress.manga))
    if (entry.deletedAt != null) add(parseMangaKey(key), entry.movedTo);
  return out;
}

/** Where `key`'s manga lives now, past every move; `key` itself on a loop. */
export function followMoves(key: MangaKey, moves: readonly Move[]) {
  const next = new Map(moves.map((m) => [m.from, m.to]));
  const seen = new Set<MangaKey>([key]);
  let at = key;
  for (let to = next.get(at); to; to = next.get(at)) {
    if (seen.has(to)) return key;
    seen.add(to);
    at = to;
  }
  return at;
}
