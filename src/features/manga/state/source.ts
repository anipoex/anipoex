import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { toast } from "@/components/ui/toast";
import { runtime, type SourceManga } from "@/features/extensions";
import { network$ } from "@/state/network";
import { ObservablePersist } from "@/state/observable-persist";
import { pickMatch, readMatch, type Titles } from "../utils/source-match";
import { SEARCH_TIMEOUT_MS, withTimeout } from "../utils/with-timeout";
import { readChapters } from "./chapters";
import { readManual } from "./manual-matches";

/** Per AniList id, the chapters' source and its match; read via `readMatch`. */
export const source$ = observable<Record<number, unknown>>({});

/** Mangas whose source search is in flight; not persisted. */
export const matching$ = observable<Record<number, boolean>>({});

syncObservable(source$, {
  persist: { name: "source-matches", plugin: ObservablePersist },
});

const tickets: Record<number, number> = {};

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
 * Stores the pick at once, then searches the source for the manga unless a
 * page was set by hand or its chapters are stored. The last pick per manga
 * wins; a failed search leaves the pick unmatched. Resolves to the stored
 * match (null for none), `{ error }` when the search failed, or undefined
 * when a later pick took over. `auto` marks a pick a scan made.
 */
export async function selectSource(
  mangaId: number,
  source: { id: string; name: string },
  titles: Titles,
  timeoutMs = SEARCH_TIMEOUT_MS,
  auto = false,
) {
  const ticket = (tickets[mangaId] ?? 0) + 1;
  tickets[mangaId] = ticket;
  const mark = auto ? { auto: true as const } : {};
  source$[mangaId].set({ sourceId: source.id, ...mark });
  matching$[mangaId].set(true);

  try {
    // A page set by hand wins; a source with stored chapters keeps the page
    // it matched then.
    const manga =
      readManual(mangaId, source.id) ??
      (await readChapters(mangaId, source.id))?.manga ??
      (await findManga(source.id, titles, timeoutMs));
    if (ticket !== tickets[mangaId]) return;
    const match = manga && {
      url: manga.url,
      title: manga.title,
      memo: manga.memo,
    };
    source$[mangaId].set({ sourceId: source.id, manga: match, ...mark });
    return match;
  } catch (error) {
    if (ticket !== tickets[mangaId]) return;
    if (network$.online.peek()) toast.error(`Couldn't search ${source.name}`);
    return { error };
  } finally {
    if (ticket === tickets[mangaId]) matching$[mangaId].set(false);
  }
}

/** Stores the match as given, dropping a search still running for the manga. */
export function storeMatch(
  mangaId: number,
  sourceId: string,
  manga: { url: string; title: string; memo?: string | null },
) {
  tickets[mangaId] = (tickets[mangaId] ?? 0) + 1;
  source$[mangaId].set({ sourceId, manga });
  matching$[mangaId].set(false);
}

/** Puts back what `source$` held before, dropping a search still running. */
export function restoreMatch(mangaId: number, previous: unknown) {
  tickets[mangaId] = (tickets[mangaId] ?? 0) + 1;
  if (previous === undefined) source$[mangaId].delete();
  else source$[mangaId].set(previous as object);
  matching$[mangaId].set(false);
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
  mangaId: number,
  sourceId: string,
  byHand = false,
) {
  if (readMatch(source$[mangaId].peek())?.sourceId !== sourceId) return;
  tickets[mangaId] = (tickets[mangaId] ?? 0) + 1;
  if (byHand) source$[mangaId].set({ deselected: true });
  else source$[mangaId].delete();
  matching$[mangaId].set(false);
}

/** Searches a pick whose search never finished, unless one is running. */
export function resumeSource(
  mangaId: number,
  source: { id: string; name: string },
  titles: Titles,
) {
  const stored = readMatch(source$[mangaId].get());
  if (
    stored?.sourceId !== source.id ||
    stored.manga !== undefined ||
    matching$[mangaId].get()
  )
    return;
  return selectSource(mangaId, source, titles, undefined, stored.auto);
}
