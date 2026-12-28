import {
  ObservableHint,
  type OpaqueObject,
  observable,
  syncState,
  when,
} from "@legendapp/state";
import { synced } from "@legendapp/state/sync";
import {
  readStoredChapters,
  type StoredChapters,
  writeStoredChapters,
} from "../utils/chapter-storage";
import type { MangaKey } from "../utils/manga-key";
import { isLive } from "../utils/source-exclusions";
import { exclusions$ } from "./exclusions";

/** Where one manga's chapters in one source are kept. */
export const chaptersKey = (key: string, sourceId: string) =>
  `${key}/${sourceId}`;

/**
 * Per manga and source, the chapters it last answered with, read on first use.
 * Opaque, or Legend keeps a node per chapter field for good: see `setChapters`.
 */
export const chapters$ = observable<
  Record<string, OpaqueObject<StoredChapters> | undefined>
>((key: string) =>
  synced<StoredChapters | undefined, OpaqueObject<StoredChapters> | undefined>({
    get: () => readStoredChapters(key),
    set: ({ value }) => writeStoredChapters(key, value),
    transform: { load: (value) => value && ObservableHint.opaque(value) },
  }),
);

export function setChapters(
  key: MangaKey,
  sourceId: string,
  value: StoredChapters,
) {
  const entry$ = chapters$[chaptersKey(key, sourceId)];
  const old = entry$.peek();
  // Legend's own diff stops at an opaque value: an equal list would notify.
  // Cheap checks first, so a changed list skips stringifying both.
  if (
    old?.chapters.length === value.chapters.length &&
    JSON.stringify(old.manga) === JSON.stringify(value.manga) &&
    JSON.stringify(old.chapters) === JSON.stringify(value.chapters)
  )
    return;
  entry$.set(ObservableHint.opaque(value));
}

/**
 * The stored chapters once storage answers; undefined when there are none or
 * they can't be read.
 */
export async function readChapters(key: MangaKey, sourceId: string) {
  const entry$ = chapters$[chaptersKey(key, sourceId)];
  const state$ = syncState(entry$);
  entry$.peek();
  await when(() => state$.isLoaded.get() || !!state$.error.get());
  return entry$.peek();
}

function drop(key: string) {
  const entry$ = chapters$[key];
  // A never-read entry has nothing in memory; a set wouldn't reach storage.
  if (syncState(entry$).isLoaded.peek()) entry$.set(undefined);
  else writeStoredChapters(key, undefined);
}

export const dropChapters = (key: MangaKey, sourceId: string) =>
  drop(chaptersKey(key, sourceId));

// A source that becomes excluded loses its stored list.
exclusions$.onChange(({ changes, getPrevious, isFromPersist }) => {
  if (isFromPersist) return;
  const prev = getPrevious() ?? {};
  for (const key of new Set(changes.map(({ path }) => path[0]))) {
    if (!key) continue;
    for (const [sourceId, record] of Object.entries(
      exclusions$[key].peek() ?? {},
    ))
      if (isLive(record) && !isLive(prev[key]?.[sourceId]))
        drop(chaptersKey(key, sourceId));
  }
});
