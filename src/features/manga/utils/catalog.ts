import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import {
  type LocalManga,
  localMangas,
} from "@/features/local-catalog/utils/to-manga";
import { anilistIdOf, keyParts, type MangaKey } from "./manga-key";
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

const notYet = async () => {
  throw new Error("Tracking local manga comes next");
};

/** AniList's lists still read through Apollo; only local manga list here. */
export const localCatalog: Catalog & {
  list(): LocalManga[];
  entry(key: MangaKey): LocalManga | undefined;
} = {
  list: () => {
    const docs = localCatalog$.docs.get();
    return localMangas(docs?.catalog, docs?.progress);
  },
  entry: (key) => localCatalog.list().find((manga) => manga.key === key),
  // shortcut: read-only until P4 writes the gist.
  saveProgress: notYet,
  remove: notYet,
};

/** The catalog that keeps this manga's entry. */
export function catalogFor(key: MangaKey): Catalog {
  if (anilistIdOf(key) != null) return anilistCatalog;
  if (keyParts(key).source === "local") return localCatalog;
  throw new Error(`No catalog for ${key} yet`);
}
