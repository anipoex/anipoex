import { batch, observable } from "@legendapp/state";
import type { MangaKey } from "../utils/manga-key";
import { entryKey, type MangaEntry } from "../utils/to-entries";

/** The manga list's select mode and its picks by key; not persisted. */
export const select$ = observable({
  active: false,
  ids: {} as Record<MangaKey, true>,
  count: (): number => Object.keys(select$.ids.get()).length,
});

// Plain arrays: an observable would wrap every Apollo object in a proxy.
/** The list on screen, filters applied: what Select all and Invert take. */
let shown: MangaEntry[] = [];
/** The whole list, filters aside: picks hidden by a filter stay picked. */
let listed: MangaEntry[] = [];

const toIds = (keys: MangaKey[]) =>
  Object.fromEntries(keys.map((key) => [key, true as const]));

const keysOf = (entries: MangaEntry[]) => entries.map(entryKey);

/** Starts selecting, with `id`'s card picked when given. */
export function enterSelect(id?: MangaKey) {
  batch(() => {
    select$.ids.set(toIds(id == null ? [] : [id]));
    select$.active.set(true);
  });
}

export function exitSelect() {
  if (!select$.active.peek()) return;
  batch(() => {
    select$.active.set(false);
    select$.ids.set({});
  });
}

export function toggleSelect(id: MangaKey) {
  if (select$.ids[id].peek()) select$.ids[id].delete();
  else select$.ids[id].set(true);
}

/** Picks every manga shown, keeping picks a filter hides. */
export function selectAll() {
  select$.ids.assign(toIds(keysOf(shown)));
}

export function deselectAll() {
  select$.ids.set({});
}

/** Flips each manga shown; picks a filter hides stay as they are. */
export function invertSelection() {
  const ids = select$.ids.peek();
  const keys = keysOf(shown);
  const on = new Set(keys);
  select$.ids.set(
    toIds([
      ...(Object.keys(ids) as MangaKey[]).filter((key) => !on.has(key)),
      ...keys.filter((key) => !ids[key]),
    ]),
  );
}

/** The picked manga, in the list's order, whether a filter shows them or not. */
export function selectedEntries() {
  const ids = select$.ids.peek();
  return listed.filter((entry) => ids[entryKey(entry)]);
}

/**
 * Takes the list and what its filters show. Picks gone from the list drop, and
 * select mode ends if none is left; a filter alone never ends it.
 */
export function showForSelect(list: MangaEntry[], filtered: MangaEntry[]) {
  // shortcut: local manga join select mode once P4 can save them.
  listed = list.filter((entry) => !entry.key);
  shown = filtered.filter((entry) => !entry.key);
  const ids = select$.ids.peek();
  const picked = Object.keys(ids).length;
  if (!picked) return;
  const on = new Set(keysOf(list));
  const kept = (Object.keys(ids) as MangaKey[]).filter((key) => on.has(key));
  if (kept.length === picked) return;
  if (!kept.length) exitSelect();
  else select$.ids.set(toIds(kept));
}
