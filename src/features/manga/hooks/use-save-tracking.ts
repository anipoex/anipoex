import { useState } from "react";
import { catalogFor } from "../utils/catalog";
import type { MangaKey } from "../utils/manga-key";
import type { SaveVariables } from "../utils/tracking-form";

/** Saves through the manga's catalog; without a key nothing is loaded yet. */
export function useSaveTracking(key: MangaKey | null) {
  const [saving, setSaving] = useState(0);
  const [removing, setRemoving] = useState(0);

  const busy = async <T>(
    set: (change: (n: number) => number) => void,
    work: () => Promise<T>,
  ) => {
    set((n) => n + 1);
    try {
      return await work();
    } finally {
      set((n) => n - 1);
    }
  };
  const target = () => {
    if (!key) throw new Error("No manga to save");
    return { key, catalog: catalogFor(key) };
  };

  return {
    saving: saving > 0,
    removing: removing > 0,
    /**
     * `queueOffline`: the caller keeps the change when AniList can't take it
     * now (no connection, its rate limit or a server error).
     */
    save: (variables: SaveVariables, { queueOffline = false } = {}) =>
      busy(setSaving, () => {
        const { key, catalog } = target();
        return catalog.saveProgress(key, variables, { queueOffline });
      }),
    remove: (entryId: number, { queueOffline = false } = {}) =>
      busy(setRemoving, () => {
        const { key, catalog } = target();
        return catalog.remove(key, entryId, { queueOffline });
      }),
  };
}
