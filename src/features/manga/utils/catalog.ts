import { observable } from "@legendapp/state";
import {
  localCatalog$,
  setLocalDocs,
} from "@/features/local-catalog/state/local-catalog";
import {
  deleteManga,
  editManga,
  type Removed,
  restoreManga,
} from "@/features/local-catalog/utils/edit";
import {
  type CatalogEntry,
  newLocalId,
  type ProgressDoc,
  type ProgressEntry,
  TRACKED_SOURCES,
} from "@/features/local-catalog/utils/files";
import {
  applyRemove,
  applySave,
  undoSave,
} from "@/features/local-catalog/utils/save";
import {
  holderOf,
  type LocalManga,
  localMangas,
} from "@/features/local-catalog/utils/to-manga";
import { trackerOf, trackers } from "@/features/trackers/registry";
import { linksOf, noteSave, queueAll } from "@/features/trackers/state/sends";
import { seriesOf } from "@/features/trackers/state/series";
import type { TrackerId } from "@/features/trackers/tracker";
import {
  placeholderEntry,
  seriesEntry,
} from "@/features/trackers/utils/to-entry";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { succeeded } from "@/utils/haptics";
import { anilistIdOf, keyParts, type MangaKey, mangaKey } from "./manga-key";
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

export const NO_CATALOG =
  "Set up the local catalog in Settings › Sync to keep this manga";

export const UNDO_SKIPPED = "Not undone: it changed on another device since";

/** The manga's key in the progress file: a catalog id, or the whole key. */
const fileKey = (key: MangaKey) => {
  const { source, id } = keyParts(key);
  return source === "local" ? id : key;
};

// Added by hand and not yet in a list: written with its first save, so a
// cancelled tracking sheet leaves nothing in the gist. Session only.
const unsaved$ = observable<Record<string, CatalogEntry>>({});

/** Changes the device's copy of the progress file; the next sync sends it. */
function changeLocal(
  key: MangaKey,
  change: (doc: ProgressDoc) => ProgressDoc,
  quiet?: boolean,
) {
  const docs = localCatalog$.docs.peek();
  if (!docs) throw new Error(NO_CATALOG);
  const progress = change(docs.progress);
  const added = unsaved$[fileKey(key)].peek();
  if (added) {
    unsaved$[fileKey(key)].delete();
    setLocalDocs({
      progress,
      catalog: { ...docs.catalog, manga: [...docs.catalog.manga, added] },
    });
  } else if (progress !== docs.progress)
    setLocalDocs({ catalog: docs.catalog, progress });
  if (!quiet) succeeded();
  const saved = progress.manga[fileKey(key)];
  noteSave(key, docs.progress.manga[fileKey(key)], saved);
  return saved;
}

// Session only: a match confirmed and then never saved is simply dropped.
const pendingLinks = new Map<MangaKey, Record<string, string | null>>();

/**
 * Manga anipoex keeps in the catalog gist: its own (`local:`) and tracker
 * entries (`mangaupdates:`). AniList's lists still read through Apollo.
 */
export const localCatalog: Catalog & {
  list(): LocalManga[];
  entry(key: MangaKey): LocalManga | undefined;
  /** The manga in your lists that is `key`, maybe a local one linked to it. */
  holder(key: MangaKey): LocalManga | undefined;
  /** Sets (null drops) its ids on other sites with its next save; undefined forgets. */
  linkOnSave(
    key: MangaKey,
    links: Record<string, string | null> | undefined,
  ): void;
  /** The manga's record in the progress file, for an Undo to put back. */
  saved(key: MangaKey): ProgressEntry | undefined;
  /** Holds the entry `make` builds with a new id until its first save. */
  add(make: (id: number) => CatalogEntry): MangaKey;
  /** Writes `entry` over its manga's row; progress and trackers stay. */
  edit(entry: CatalogEntry): void;
  /** Deletes the manga and its progress; what it took, for `restore`. */
  delete(key: MangaKey): Removed | undefined;
  /** Puts a deleted manga back; false when its row is live again. */
  restore(removed: Removed): boolean;
  /** Undoes a save from `before` to `after`; false when it changed since. */
  undo(
    key: MangaKey,
    before: ProgressEntry | undefined,
    after: ProgressEntry,
  ): boolean;
} = {
  list: () => {
    const docs = localCatalog$.docs.get();
    const unsaved = Object.values(unsaved$.get());
    const catalog =
      docs && unsaved.length
        ? { ...docs.catalog, manga: [...docs.catalog.manga, ...unsaved] }
        : docs?.catalog;
    return localMangas(catalog, docs?.progress, {
      sources: trackers.map((t) => seriesOf(t.id).byId.get()),
      entry: (tracker, id) => {
        const site = trackerOf(tracker as TrackerId);
        const cached = seriesOf(site.id).byId.get()?.[id];
        return cached ? seriesEntry(cached) : placeholderEntry(site.name, id);
      },
    });
  },
  entry: (key) => localCatalog.list().find((manga) => manga.key === key),
  holder: (key) =>
    holderOf(localCatalog.list(), localCatalog$.docs.get()?.progress, key),
  linkOnSave: (key, links) =>
    links ? pendingLinks.set(key, links) : pendingLinks.delete(key),
  saved: (key) => localCatalog$.docs.peek()?.progress.manga[fileKey(key)],
  add: (make) => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error(NO_CATALOG);
    const entry = make(newLocalId(docs.catalog, docs.progress));
    unsaved$[entry.id].set(entry);
    return mangaKey("local", String(entry.id));
  },
  edit: (entry) => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error(NO_CATALOG);
    setLocalDocs(editManga(docs, entry));
  },
  delete: (key) => {
    const docs = localCatalog$.docs.peek();
    if (!docs) throw new Error(NO_CATALOG);
    const deleted = deleteManga(docs, Number(fileKey(key)), Date.now());
    if (!deleted) return undefined;
    const { removed, ...next } = deleted;
    const links = linksOf(key);
    setLocalDocs(next);
    if (removed.progress?.status)
      queueAll(
        key,
        { remove: true, title: removed.row.title?.userPreferred ?? undefined },
        links,
      );
    return removed;
  },
  restore: (removed) => {
    const docs = localCatalog$.docs.peek();
    const next = docs && restoreManga(docs, removed, Date.now());
    if (!next) return false;
    setLocalDocs(next);
    if (removed.progress?.status)
      queueAll(mangaKey("local", String(removed.row.id)), { added: true });
    return true;
  },
  undo: (key, before, after) => {
    const now = localCatalog.saved(key);
    const next = undoSave(now, before, after, Date.now());
    if (!next) return false;
    if (next !== now)
      changeLocal(key, (doc) => ({
        ...doc,
        manga: { ...doc.manga, [fileKey(key)]: next },
      }));
    return true;
  },
  saveProgress: async (key, { score, ...change }, options) => {
    const file = fileKey(key);
    const format = session$.user.peek()?.scoreFormat;
    const saved = changeLocal(
      key,
      (doc) => {
        const kept = doc.manga[file]?.score;
        // A score as the viewer sees it keeps the finer one another app saved.
        const same =
          typeof kept === "number" && fromHundred(kept, format) === score;
        return applySave(
          doc,
          file,
          {
            ...change,
            score: same ? kept : toHundred(score, format),
            links: pendingLinks.get(key),
          },
          Date.now(),
        );
      },
      options?.quiet,
    );
    pendingLinks.delete(key);
    return {
      id: Number(file) || 0,
      status: saved?.status as MediaListStatus | undefined,
    };
  },
  remove: async (key, _entryId, options) => {
    changeLocal(
      key,
      (doc) => applyRemove(doc, fileKey(key), Date.now()),
      options?.quiet,
    );
  },
};

/** The catalog that keeps this manga's entry. */
export function catalogFor(key: MangaKey): Catalog {
  if (anilistIdOf(key) != null) return anilistCatalog;
  const { source } = keyParts(key);
  if (source === "local" || TRACKED_SOURCES.includes(source))
    return localCatalog;
  throw new Error(`No catalog for ${key} yet`);
}
