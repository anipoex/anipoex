import type { MediaListStatus } from "@/graphql/types.generated";
import { MANGA_STATUS_ENTRIES } from "../constants";
import type { MangaListCountsQuery } from "../graphql/manga-list.generated";
import { accountName, sameList } from "./custom-lists";
import { customKey, type ListKey } from "./parse-list";

export type ListCounts = Record<MediaListStatus, number | null>;

/**
 * Entries per status, `null` until loaded. Custom lists hold entries already
 * filed under a status, so they never add to a count.
 */
export function toCounts(data: MangaListCountsQuery | undefined): ListCounts {
  const lists = data?.MediaListCollection?.lists;

  return Object.fromEntries(
    MANGA_STATUS_ENTRIES.map(([status]) => [
      status,
      lists
        ? lists.reduce(
            (n, list) =>
              list && !list.isCustomList && list.status === status
                ? n + (list.entries?.length ?? 0)
                : n,
            0,
          )
        : null,
    ]),
  ) as ListCounts;
}

export interface CustomList {
  name: string;
  key: ListKey;
  count: number;
}

/**
 * The account's list names as AniList keeps them, repeats included: what a
 * change sends back, since a dropped repeat would move the lists after it.
 */
export const accountNames = (data: MangaListCountsQuery | null | undefined) =>
  data?.MediaListCollection?.user?.mediaListOptions?.mangaList?.customLists?.filter(
    (name) => name != null,
  ) ?? null;

/**
 * The account's custom lists in its order, null until loaded. An empty list
 * has no group, so it counts 0. A repeated name shows once: the app keys
 * lists by name.
 */
export function toCustomLists(
  data: MangaListCountsQuery | undefined,
): CustomList[] | null {
  const names = accountNames(data);
  if (!names) return null;

  return [...new Set(names)].map((name) => ({
    name,
    key: customKey(name),
    count:
      data?.MediaListCollection?.lists?.find(
        (list) => list?.isCustomList && sameList(list.name, name),
      )?.entries?.length ?? 0,
  }));
}

/** Each list entry's status and custom lists, by entry id, from the groups. */
export function toMembership(data: MangaListCountsQuery | undefined) {
  const byEntry = new Map<
    number,
    { status?: MediaListStatus; lists: string[] }
  >();
  const names = accountNames(data) ?? [];
  for (const list of data?.MediaListCollection?.lists ?? []) {
    const name =
      list?.isCustomList && list.name
        ? (accountName(names, list.name) ?? list.name)
        : undefined;
    for (const entry of list?.entries ?? []) {
      if (!entry) continue;
      const known = byEntry.get(entry.id) ?? { lists: [] };
      if (name && !known.lists.includes(name)) known.lists.push(name);
      else if (list?.status) known.status = list.status;
      byEntry.set(entry.id, known);
    }
  }
  return byEntry;
}

export type Membership = ReturnType<typeof toMembership>;
