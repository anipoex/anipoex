import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { toast } from "@/components/ui/toast";
import { runtime, type SourceManga } from "@/features/extensions";
import { network$ } from "@/state/network";
import { ObservablePersist } from "@/state/observable-persist";
import type { MangaKey } from "../utils/manga-key";
import { pickMatch, readMatch, type Titles } from "../utils/source-match";
import { SEARCH_TIMEOUT_MS, withTimeout } from "../utils/with-timeout";
import { readChapters } from "./chapters";
import { readManual } from "./manual-matches";

/** Per manga key, the chapters' source and its match; read via `readMatch`. */
export const source$ = observable<Record<string, unknown>>({});

/** Mangas whose source search is in flight; not persisted. */
export const matching$ = observable<Record<string, boolean>>({});

syncObservable(source$, {
  persist: { name: "source-matches", plugin: ObservablePersist },
});

const tickets: Record<string, number> = {};

/**
 * The source's page for the manga, or null when no result equals a title;
 * rejects when the search fails or times out.
 */
export async function findManga(
  sourceId: string,
  titles: Titles,
  timeoutMs = SEARCH_TIMEOUT_MS,
): Promise<SourceManga | null> {
  const passes = [
    { search: titles.search, all: titles.all },
    ...(titles.prequel ? [titles.prequel] : []),
  ];
  // The manga's own page first: one under a prequel's title is the last resort.
  for (const { search, all } of passes)
    for (const query of new Set(search.filter(Boolean))) {
      const { mangas } = await withTimeout(
        runtime.search(sourceId, query as string, 1),
        timeoutMs,
      );
      const manga = pickMatch(mangas, all);
      if (manga) return manga;
    }
  return null;
}

/**
 * Stores the pick at once; the last pick per manga wins. Resolves to the match
 * (null for none), `{ error }`, or undefined when a later pick took over.
 */
export async function selectSource(
  key: MangaKey,
  source: { id: string; name: string },
  titles: Titles,
  timeoutMs = SEARCH_TIMEOUT_MS,
  auto = false,
) {
  const ticket = (tickets[key] ?? 0) + 1;
  tickets[key] = ticket;
  const mark = auto ? { auto: true as const } : {};
  source$[key].set({ sourceId: source.id, ...mark });
  matching$[key].set(true);

  try {
    // A page set by hand wins; a source with stored chapters keeps the page
    // it matched then.
    const manga =
      readManual(key, source.id) ??
      (await readChapters(key, source.id))?.manga ??
      (await findManga(source.id, titles, timeoutMs));
    if (ticket !== tickets[key]) return;
    const match = manga && {
      url: manga.url,
      title: manga.title,
      memo: manga.memo,
    };
    source$[key].set({ sourceId: source.id, manga: match, ...mark });
    return match;
  } catch (error) {
    if (ticket !== tickets[key]) return;
    if (network$.online.peek()) toast.error(`Couldn't search ${source.name}`);
    return { error };
  } finally {
    if (ticket === tickets[key]) matching$[key].set(false);
  }
}

/** Stores the match as given, dropping a search still running for the manga. */
export function storeMatch(
  key: MangaKey,
  sourceId: string,
  manga: { url: string; title: string; memo?: string | null },
) {
  tickets[key] = (tickets[key] ?? 0) + 1;
  source$[key].set({ sourceId, manga });
  matching$[key].set(false);
}

/** Puts back what `source$` held before, dropping a search still running. */
export function restoreMatch(key: MangaKey, previous: unknown) {
  tickets[key] = (tickets[key] ?? 0) + 1;
  if (previous === undefined) source$[key].delete();
  else source$[key].set(previous as object);
  matching$[key].set(false);
}

/**
 * No source because the user deselected it: opening the detail picks none and
 * the list shows no `+N`, until the user or a scan picks one.
 */
export const isDeselected = (value: unknown) =>
  (value as { deselected?: unknown } | undefined)?.deselected === true;

/**
 * Clears the pick when it is `sourceId`, dropping its running search. `byHand`
 * keeps it cleared on opening; otherwise the key goes and the detail picks.
 */
export function deselectSource(
  key: MangaKey,
  sourceId: string,
  byHand = false,
) {
  if (readMatch(source$[key].peek())?.sourceId !== sourceId) return;
  tickets[key] = (tickets[key] ?? 0) + 1;
  if (byHand) source$[key].set({ deselected: true });
  else source$[key].delete();
  matching$[key].set(false);
}

/** Searches a pick whose search never finished, unless one is running. */
export function resumeSource(
  key: MangaKey,
  source: { id: string; name: string },
  titles: Titles,
) {
  const stored = readMatch(source$[key].get());
  if (
    stored?.sourceId !== source.id ||
    stored.manga !== undefined ||
    matching$[key].get()
  )
    return;
  return selectSource(key, source, titles, undefined, stored.auto);
}
