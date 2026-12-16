import { anilistIdOf, type MangaKey } from "./manga-key";
import { removeTracking, saveTracking } from "./save-tracking";
import type { SaveVariables } from "./tracking-form";

type SaveOptions = {
  /** Keep the change when the catalog can't take it now. */
  queueOffline?: boolean;
};

/** Where a manga's list entry lives, by the source its key names. */
export interface Catalog {
  saveProgress(
    key: MangaKey,
    change: SaveVariables,
    options?: SaveOptions,
  ): ReturnType<typeof saveTracking>;
  /** AniList removes by its entry id, which the key doesn't carry. */
  remove(key: MangaKey, entryId: number, options?: SaveOptions): Promise<void>;
}

function anilistId(key: MangaKey) {
  const id = anilistIdOf(key);
  if (id == null) throw new Error(`Not an AniList manga: ${key}`);
  return id;
}

export const anilistCatalog: Catalog = {
  saveProgress: (key, change, options) =>
    saveTracking(anilistId(key), change, options),
  remove: (key, entryId, options) =>
    removeTracking(anilistId(key), entryId, options),
};

/** The catalog that keeps this manga's entry. */
export function catalogFor(key: MangaKey): Catalog {
  // shortcut: only AniList until the local catalog lands (P3).
  if (anilistIdOf(key) == null) throw new Error(`No catalog for ${key} yet`);
  return anilistCatalog;
}
