import { batch, observable } from "@legendapp/state";
import type { MangaEntry } from "../utils/to-entries";

/** The manga list's select mode and its picks by id; not persisted. */
export const select$ = observable({
  active: false,
  ids: {} as Record<number, true>,
  count: (): number => Object.keys(select$.ids.get()).length,
});

// Plain arrays: an observable would wrap every Apollo object in a proxy.
/** The list on screen, filters applied: what Select all and Invert take. */
let shown: MangaEntry[] = [];
/** The whole list, filters aside: picks hidden by a filter stay picked. */
let listed: MangaEntry[] = [];

const toIds = (ids: number[]) =>
  Object.fromEntries(ids.map((id) => [id, true as const]));

/** Starts selecting, with `id`'s card picked when given. */
export function enterSelect(id?: number) {
  batch(() => {
    select$.ids.set(id == null ? {} : { [id]: true });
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

export function toggleSelect(id: number) {
  if (select$.ids[id].peek()) select$.ids[id].delete();
  else select$.ids[id].set(true);
}

/** Picks every manga shown, keeping picks a filter hides. */
export function selectAll() {
  select$.ids.assign(toIds(shown.map(({ id }) => id)));
}

export function deselectAll() {
  select$.ids.set({});
}

/** Flips each manga shown; picks a filter hides stay as they are. */
export function invertSelection() {
  const ids = select$.ids.peek();
  const on = new Set(shown.map(({ id }) => id));
  select$.ids.set(
    toIds([
      ...Object.keys(ids)
        .map(Number)
        .filter((id) => !on.has(id)),
      ...shown.filter(({ id }) => !ids[id]).map(({ id }) => id),
    ]),
  );
}

/** The picked manga, in the list's order, whether a filter shows them or not. */
export function selectedEntries() {
  const ids = select$.ids.peek();
  return listed.filter(({ id }) => ids[id]);
}

/**
 * Takes the list and what its filters show. Picks gone from the list drop, and
 * select mode ends if none is left; a filter alone never ends it.
 */
export function showForSelect(list: MangaEntry[], filtered: MangaEntry[]) {
  listed = list;
  shown = filtered;
  const ids = select$.ids.peek();
  const picked = Object.keys(ids).length;
  if (!picked) return;
  const on = new Set(list.map(({ id }) => id));
  const kept = Object.keys(ids)
    .map(Number)
    .filter((id) => on.has(id));
  if (kept.length === picked) return;
  if (!kept.length) exitSelect();
  else select$.ids.set(toIds(kept));
}
