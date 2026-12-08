import { observable } from "@legendapp/state";
import { runtime, type SourceManga } from "@/features/extensions";
import { mediaKey, PARALLEL_BATCH } from "../utils/msu";
import { SEARCH_TIMEOUT_MS, withTimeout } from "../utils/with-timeout";
import { chapters$, chaptersKey, setChapters } from "./chapters";

/** One source's results for the title being searched, page by page. */
export interface RailState {
  status: "loading" | "done" | "error";
  mangas: SourceManga[];
  page: number;
  hasNextPage: boolean;
  loadingMore: boolean;
  error?: string;
}

/**
 * Per manga, the sources searching by title and what each answered; a
 * source present is searching. Not persisted.
 */
export const titleSearch$ = observable<
  Record<string, Record<string, RailState>>
>({});

/** Per manga, the title being searched. */
export const titleQuery$ = observable<Record<string, string>>({});

// Per manga and source: a newer request makes an older answer stale.
const tickets: Record<string, number> = {};

// Per manga, what the open source sheet does with each page that lands.
const pageListeners: Record<string, (sourceId: string) => void> = {};

/**
 * Calls `listener` with the source each time one of its pages lands for the
 * manga, a stale answer aside; returns what removes it.
 */
export function onTitlePage(
  mangaId: number,
  listener: (sourceId: string) => void,
) {
  const key = mediaKey(mangaId);
  pageListeners[key] = listener;
  return () => {
    if (pageListeners[key] === listener) delete pageListeners[key];
  };
}
const bump = (id: string) => {
  tickets[id] = (tickets[id] ?? 0) + 1;
  return tickets[id];
};

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const fetchPage = (sourceId: string, query: string, page: number) =>
  withTimeout(runtime.search(sourceId, query, page), SEARCH_TIMEOUT_MS);

// Lists stored before covers were kept get one when a search finds their page.
function keepCover(key: string, sourceId: string, mangas: SourceManga[]) {
  const entry = chapters$[chaptersKey(key, sourceId)].peek();
  if (!entry || entry.manga.thumbnailUrl) return;
  const found = mangas.find((manga) => manga.url === entry.manga.url);
  if (found?.thumbnailUrl)
    setChapters(key, sourceId, {
      ...entry,
      manga: { ...entry.manga, thumbnailUrl: found.thumbnailUrl },
    });
}

const LOADING: RailState = {
  status: "loading",
  mangas: [],
  page: 0,
  hasNextPage: false,
  loadingMore: false,
};

async function loadFirst(
  key: string,
  sourceId: string,
  query: string,
  mine: number,
) {
  const id = `${key}/${sourceId}`;
  // Stopped or replaced while it waited for a free slot.
  if (tickets[id] !== mine) return;
  try {
    const { mangas, hasNextPage } = await fetchPage(sourceId, query, 1);
    if (tickets[id] !== mine) return;
    keepCover(key, sourceId, mangas);
    titleSearch$[key][sourceId].set({
      status: "done",
      mangas,
      page: 1,
      hasNextPage,
      loadingMore: false,
    });
    pageListeners[key]?.(sourceId);
  } catch (error) {
    if (tickets[id] !== mine) return;
    titleSearch$[key][sourceId].set({
      status: "error",
      mangas: [],
      page: 0,
      hasNextPage: false,
      loadingMore: false,
      error: message(error),
    });
  }
}

/** Searches page 1 of each source for `query`, a few at a time like a scan. */
export async function startTitleSearch(
  mangaId: number,
  sourceIds: string[],
  query: string,
) {
  const key = mediaKey(mangaId);
  titleQuery$[key].set(query);
  // Every source shows loading at once; the rest wait for a free slot.
  const queue = sourceIds.map((sourceId) => {
    titleSearch$[key][sourceId].set(LOADING);
    return { sourceId, mine: bump(`${key}/${sourceId}`) };
  });
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift())
      await loadFirst(key, next.sourceId, query, next.mine);
  };
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL_BATCH, queue.length) }, work),
  );
}

/** A new title for every source already searching. */
export const submitTitleQuery = (mangaId: number, query: string) =>
  startTitleSearch(
    mangaId,
    Object.keys(titleSearch$[mediaKey(mangaId)].peek() ?? {}),
    query,
  );

/** Appends the next page minus results listed; a failure keeps the rows. */
export async function loadMoreTitles(mangaId: number, sourceId: string) {
  const key = mediaKey(mangaId);
  const rail$ = titleSearch$[key][sourceId];
  const rail = rail$.peek();
  if (rail?.status !== "done" || rail.loadingMore || !rail.hasNextPage) return;
  const id = `${key}/${sourceId}`;
  const mine = bump(id);
  rail$.loadingMore.set(true);
  try {
    const { mangas, hasNextPage } = await fetchPage(
      sourceId,
      titleQuery$[key].peek() ?? "",
      rail.page + 1,
    );
    if (tickets[id] !== mine) return;
    keepCover(key, sourceId, mangas);
    const listed = new Set(rail.mangas.map((manga) => manga.url));
    rail$.set({
      status: "done",
      mangas: [
        ...rail.mangas,
        ...mangas.filter((manga) => !listed.has(manga.url)),
      ],
      page: rail.page + 1,
      hasNextPage,
      loadingMore: false,
    });
    pageListeners[key]?.(sourceId);
  } catch (error) {
    if (tickets[id] !== mine) return;
    rail$.assign({ loadingMore: false, error: message(error) });
  }
}

/** Ends the search of one source, or of every source and the title. */
export function stopTitleSearch(mangaId: number, sourceId?: string) {
  const key = mediaKey(mangaId);
  const ids = sourceId
    ? [sourceId]
    : Object.keys(titleSearch$[key].peek() ?? {});
  for (const id of ids) {
    bump(`${key}/${id}`);
    titleSearch$[key][id].delete();
  }
  if (!sourceId) {
    titleSearch$[key].delete();
    titleQuery$[key].delete();
  }
}

/** Whether every one of `ids` searches by title; tracked. */
export const areTitleSearching = (key: string, ids: string[]) =>
  ids.length > 0 &&
  ids.every((id) => titleSearch$[key][id].status.get() !== undefined);

/** Whether any source of the manga searches by title; tracked. */
export const isTitleSearching = (key: string) =>
  Object.keys(titleSearch$[key].get() ?? {}).length > 0;
