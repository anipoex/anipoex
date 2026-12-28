import { MediaStatus } from "@/graphql/types.generated";
import type { ListOptions, TriState } from "./list-options";
import { type MangaKey, parseMangaKey } from "./manga-key";
import { unreadChapters } from "./source-classify";
import { type EntryFields, entryKey, type MangaEntry } from "./to-entries";

export interface ListLookups {
  fields: Record<MangaKey, EntryFields>;
  /** With `read`, only as far as the source can be read in order from it. */
  latest: (key: MangaKey, read?: number) => number | undefined;
  downloaded: ReadonlySet<MangaKey>;
}

/** Whether the options read the latest chapter, which costs a lookup per entry. */
export function needsLatest({ filters, sort }: ListOptions): boolean {
  return (
    filters.unread !== "any" || sort.by === "unread" || sort.by === "chapters"
  );
}

/** Manga with at least one downloaded chapter, from "key/source" keys. */
export function downloadedKeys(
  downloaded: Record<string, Record<string, unknown>>,
): Set<MangaKey> {
  const keys = new Set<MangaKey>();
  for (const [key, chapters] of Object.entries(downloaded)) {
    const manga = parseMangaKey(key.split("/")[0]);
    if (manga && Object.keys(chapters).length > 0) keys.add(manga);
  }
  return keys;
}

const passes = (state: TriState, value: boolean) =>
  state === "any" || (state === "include") === value;

const collator = new Intl.Collator(undefined, { sensitivity: "base" });

interface Row {
  entry: MangaEntry;
  title: string | undefined;
  value: number | string | undefined;
}

export function applyListOptions(
  entries: MangaEntry[],
  { filters, sort }: ListOptions,
  { fields, latest, downloaded }: ListLookups,
): MangaEntry[] {
  const needsUnread = filters.unread !== "any" || sort.by === "unread";
  const progress = (entry: MangaEntry) =>
    fields[entryKey(entry)]?.progress ?? 0;
  const unreadOf = (entry: MangaEntry) => {
    const last = latest(entryKey(entry), progress(entry));
    return last === undefined
      ? undefined
      : unreadChapters(progress(entry), last);
  };

  const value = (
    entry: MangaEntry,
    title: string | undefined,
    unread: number | undefined,
  ) => {
    switch (sort.by) {
      case "title":
        return title;
      case "unread":
        return unread;
      case "chapters":
        return entry.chapters ?? latest(entryKey(entry));
      case "updated":
        return fields[entryKey(entry)]?.updatedAt;
      case "added":
        return fields[entryKey(entry)]?.createdAt;
      case "score":
        return fields[entryKey(entry)]?.score;
    }
  };

  // Each value once per pass: a comparison runs O(n log n) times.
  const rows = entries.flatMap((entry): Row[] => {
    const unread = needsUnread ? unreadOf(entry) : undefined;
    const kept =
      passes(filters.unread, (unread ?? 0) > 0) &&
      passes(filters.started, progress(entry) > 0) &&
      passes(filters.downloaded, downloaded.has(entryKey(entry))) &&
      passes(filters.completed, entry.status === MediaStatus.Finished);
    if (!kept) return [];
    const title = entry.title?.userPreferred || undefined;
    return [{ entry, title, value: value(entry, title, unread) }];
  });

  const compareTitles = (x?: string, y?: string) =>
    x === undefined || y === undefined
      ? Number(x === undefined) - Number(y === undefined)
      : collator.compare(x, y);

  const compare = (a: Row, b: Row) => {
    const [x, y] = [a.value, b.value];
    // Missing data goes last in both directions, so it ignores the direction.
    if (x === undefined || y === undefined) {
      const missing = Number(x === undefined) - Number(y === undefined);
      if (missing !== 0) return missing;
    } else {
      const order =
        typeof x === "string" && typeof y === "string"
          ? collator.compare(x, y)
          : Number(x) - Number(y);
      if (order !== 0) return sort.ascending ? order : -order;
    }
    return (
      compareTitles(a.title, b.title) ||
      a.entry.id - b.entry.id ||
      collator.compare(entryKey(a.entry), entryKey(b.entry))
    );
  };

  return rows.sort(compare).map((row) => row.entry);
}
