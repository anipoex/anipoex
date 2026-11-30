import type { MangaListQuery } from "../graphql/manga-list.generated";
import { sameList } from "./custom-lists";

/**
 * The status groups' media, or with `customList` that custom group's. AniList
 * also returns the custom groups holding a status's entries, which would
 * repeat them.
 */
export function toEntries(
  data: MangaListQuery | undefined,
  customList?: string,
) {
  const media =
    data?.MediaListCollection?.lists?.flatMap((list) =>
      !!list?.isCustomList === (customList != null) &&
      (customList == null || sameList(list?.name ?? null, customList))
        ? (list?.entries?.flatMap((entry) =>
            entry?.media ? entry.media : [],
          ) ?? [])
        : [],
    ) ?? [];
  if (customList == null) return media;
  // A group added on the device can sit beside AniList's until the next fetch.
  const seen = new Set<number>();
  return media.filter(({ id }) => !seen.has(id) && !!seen.add(id));
}

export type MangaEntry = ReturnType<typeof toEntries>[number];

export interface EntryFields {
  progress: number;
  updatedAt?: number;
  createdAt?: number;
  score?: number;
}

export function entryFields(data: MangaListQuery | undefined) {
  const fields: Record<number, EntryFields> = {};
  for (const list of data?.MediaListCollection?.lists ?? []) {
    for (const entry of list?.entries ?? []) {
      if (!entry?.media) continue;
      fields[entry.media.id] = {
        progress: entry.progress ?? 0,
        ...(entry.updatedAt != null && { updatedAt: entry.updatedAt }),
        ...(entry.createdAt != null && { createdAt: entry.createdAt }),
        ...(entry.score && { score: entry.score }),
      };
    }
  }
  return fields;
}
