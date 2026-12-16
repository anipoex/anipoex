import type { Href } from "expo-router";
import { keyParts, type MangaKey, routeMangaKey } from "./manga-key";

const PATH = /^\/manga\/([^/]+)\/([^/]+)\/sources$/;

/** The detail's route name in the tabs' stack. */
export const DETAIL_ROUTE = "manga/[source]/[id]/index";

/** The reader's route name in the tabs' stack. */
export const READER_ROUTE = "manga/[source]/[id]/reader";

/** The sheets drawn over the detail, which stays in sight under them. */
export const DETAIL_SHEETS = {
  sources: "manga/[source]/[id]/sources",
  thread: "manga/[source]/[id]/thread/[threadId]",
  newThread: "manga/[source]/[id]/new-thread",
} as const;

/** The manga's source list; `expanded` opens it at its full height. */
export const sourceListHref = (key: MangaKey, expanded?: boolean): Href => ({
  pathname: "/manga/[source]/[id]/sources",
  params: { ...keyParts(key), ...(expanded && { expanded: "1" }) },
});

/** A chapter of the manga in the reader. */
export const readerHref = (key: MangaKey, chapter: string): Href => ({
  pathname: "/manga/[source]/[id]/reader",
  params: { ...keyParts(key), chapter },
});

/** The manga a route's params name, if any. */
export function paramsKey(params: object | undefined) {
  const { source, id } = (params ?? {}) as { source?: string; id?: string };
  return source && id ? routeMangaKey(source, id) : null;
}

/** Whether the stack has the manga's detail right under its list. */
export function isOverDetail(
  state: { routes: { name: string; params?: object }[]; index: number },
  key: MangaKey,
) {
  const below = state.routes[state.index - 1];
  return below?.name === DETAIL_ROUTE && paramsKey(below.params) === key;
}

/** Whether the stack's top is a sheet over the manga's detail. */
export function isSheetOverDetail(
  state: { routes: { name: string; params?: object }[]; index: number },
  key: MangaKey,
) {
  const top = state.routes[state.index]?.name;
  return (
    Object.values<string>(DETAIL_SHEETS).includes(top) &&
    isOverDetail(state, key)
  );
}

/** The manga whose source list `pathname` shows, if any. */
export function sourceListKey(pathname: string) {
  const [, source, id] = PATH.exec(pathname) ?? [];
  return source && id ? routeMangaKey(source, id) : null;
}
