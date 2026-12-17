import {
  localCatalog$,
  setLocalDocs,
} from "@/features/local-catalog/state/local-catalog";
import type {
  ProgressDoc,
  ProgressEntry,
} from "@/features/local-catalog/utils/files";
import {
  applyRemove,
  applySave,
  undoSave,
} from "@/features/local-catalog/utils/save";
import {
  type LocalManga,
  localMangas,
} from "@/features/local-catalog/utils/to-manga";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { succeeded } from "@/utils/haptics";
import { anilistIdOf, keyParts, type MangaKey } from "./manga-key";
import { removeTracking, saveTracking } from "./save-tracking";
import { fromHundred, toHundred } from "./score-scale";
import type { SaveVariables } from "./tracking-form";

type SaveOptions = {
  /** Keep the change when the catalog can't take it now. */
  queueOffline?: boolean;
  /** No success haptic: a batch gives its own once. */
  quiet?: boolean;
};

/** What a save hands back: the entry's id, and the status it now has. */
export type SavedEntry = { id: number; status?: MediaListStatus | null };

/** Where a manga's list entry lives, by the source its key names. */
export interface Catalog {
  saveProgress(
    key: MangaKey,
    change: SaveVariables,
    options?: SaveOptions,
  ): Promise<SavedEntry | null | undefined>;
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

export const UNDO_SKIPPED = "Not undone: it changed on another device since";

/** Changes the device's copy of the progress file; the next sync sends it. */
function changeLocal(
  key: MangaKey,
  change: (doc: ProgressDoc) => ProgressDoc,
  quiet?: boolean,
) {
  const docs = localCatalog$.docs.peek();
  if (!docs) throw new Error("The local catalog hasn't loaded yet");
  const progress = change(docs.progress);
  if (progress !== docs.progress)
    setLocalDocs({ catalog: docs.catalog, progress });
  if (!quiet) succeeded();
  return progress.manga[keyParts(key).id];
}

/** AniList's lists still read through Apollo; only local manga list here. */
export const localCatalog: Catalog & {
  list(): LocalManga[];
  entry(key: MangaKey): LocalManga | undefined;
  /** The manga's record in the progress file, for an Undo to put back. */
  saved(key: MangaKey): ProgressEntry | undefined;
  /** Undoes a save from `before` to `after`; false when it changed since. */
  undo(
    key: MangaKey,
    before: ProgressEntry | undefined,
    after: ProgressEntry,
  ): boolean;
} = {
  list: () => {
    const docs = localCatalog$.docs.get();
    return localMangas(docs?.catalog, docs?.progress);
  },
  entry: (key) => localCatalog.list().find((manga) => manga.key === key),
  saved: (key) => localCatalog$.docs.peek()?.progress.manga[keyParts(key).id],
  undo: (key, before, after) => {
    const now = localCatalog.saved(key);
    const next = undoSave(now, before, after, Date.now());
    if (!next) return false;
    if (next !== now)
      changeLocal(key, (doc) => ({
        ...doc,
        manga: { ...doc.manga, [keyParts(key).id]: next },
      }));
    return true;
  },
  saveProgress: async (key, { score, ...change }, options) => {
    const id = Number(keyParts(key).id);
    const format = session$.user.peek()?.scoreFormat;
    const saved = changeLocal(
      key,
      (doc) => {
        const kept = doc.manga[String(id)]?.score;
        // A score as the viewer sees it keeps the finer one another app saved.
        const same =
          typeof kept === "number" && fromHundred(kept, format) === score;
        return applySave(
          doc,
          id,
          { ...change, score: same ? kept : toHundred(score, format) },
          Date.now(),
        );
      },
      options?.quiet,
    );
    return { id, status: saved?.status as MediaListStatus | undefined };
  },
  remove: async (key, _entryId, options) => {
    changeLocal(
      key,
      (doc) => applyRemove(doc, Number(keyParts(key).id), Date.now()),
      options?.quiet,
    );
  },
};

/** The catalog that keeps this manga's entry. */
export function catalogFor(key: MangaKey): Catalog {
  if (anilistIdOf(key) != null) return anilistCatalog;
  if (keyParts(key).source === "local") return localCatalog;
  throw new Error(`No catalog for ${key} yet`);
}
