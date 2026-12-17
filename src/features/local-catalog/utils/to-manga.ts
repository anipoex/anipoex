import type { MangaTrackingFragment } from "@/features/manga/graphql/manga-fragments.generated";
import { sameList } from "@/features/manga/utils/custom-lists";
import { mangaKey, type SourceKey } from "@/features/manga/utils/manga-key";
import type {
  EntryFields,
  MangaEntry,
} from "@/features/manga/utils/to-entries";
import { MediaListStatus, MediaStatus } from "@/graphql/types.generated";
import {
  asObject,
  type CatalogDoc,
  type CatalogEntry,
  type ProgressDoc,
  type ProgressEntry,
} from "./files";

/** A local manga as the Manga tab reads it. */
export interface LocalManga {
  key: SourceKey;
  media: MangaEntry;
  fields: EntryFields;
  /** Its custom lists' names as the progress file spells them. */
  lists: string[];
  /** The catalog's entry as read, for the detail's other fields. */
  entry: CatalogEntry;
  /**
   * Its list entry as the tracking sheet edits it, there with no status too
   * (removed keeps progress, score and dates); the score is out of 100.
   */
  tracking: MangaTrackingFragment;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const strs = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => !!str(s)) : [];
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const oneOf = <T extends string>(values: Record<string, T>, v: unknown) =>
  (Object.values(values) as unknown[]).includes(v) ? (v as T) : null;

const fuzzy = (v: unknown) => {
  const d = asObject(v) ?? {};
  return {
    __typename: "FuzzyDate" as const,
    year: num(d.year),
    month: num(d.month),
    day: num(d.day),
  };
};

/** AniList's `customLists` is `{ name: true }`; a list of names works too. */
function listNames(value: unknown) {
  if (Array.isArray(value)) return strs(value);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([name, on]) => (on ? [name] : []));
}

/**
 * The catalog keeps AniList's media shape, so this picks fields; it never
 * changes the doc, whose unknown fields stay for the next write.
 */
export function toLocalManga(
  entry: CatalogEntry,
  progress?: ProgressEntry,
): LocalManga {
  const title = asObject(entry.title) ?? {};
  const cover = asObject(entry.coverImage) ?? {};
  const status = oneOf(MediaListStatus, progress?.status);
  const read = num(progress?.progress) ?? 0;
  const score = num(progress?.score);
  const updatedAt = num(progress?.updatedAt);
  const createdAt = num(progress?.createdAt);
  return {
    key: mangaKey("local", String(entry.id)),
    media: {
      __typename: "Media",
      id: entry.id,
      key: mangaKey("local", String(entry.id)),
      title: {
        __typename: "MediaTitle",
        userPreferred: str(title.userPreferred),
        english: str(title.english),
        romaji: str(title.romaji),
        native: str(title.native),
      },
      synonyms: strs(entry.synonyms),
      coverImage: {
        __typename: "MediaCoverImage",
        extraLarge: str(cover.extraLarge),
        large: str(cover.large),
        medium: str(cover.medium),
        color: str(cover.color),
      },
      genres: strs(entry.genres),
      status: oneOf(MediaStatus, entry.status),
      chapters: num(entry.chapters),
      mediaListEntry: status && {
        __typename: "MediaList",
        id: entry.id,
        status,
        progress: read,
      },
    },
    fields: {
      progress: read,
      // The gist keeps epoch ms; AniList's list, sorted beside, seconds.
      ...(updatedAt && { updatedAt: Math.floor(updatedAt / 1000) }),
      ...(createdAt && { createdAt: Math.floor(createdAt / 1000) }),
      // Out of 100, as the gist keeps it; the list rescales it to sort.
      ...(score && { score }),
    },
    lists: listNames(progress?.customLists),
    entry,
    tracking: {
      __typename: "MediaList",
      status,
      progress: read,
      score: score ?? 0,
      repeat: num(progress?.repeat) ?? 0,
      notes: str(progress?.notes),
      startedAt: fuzzy(progress?.startedAt),
      completedAt: fuzzy(progress?.completedAt),
      customLists: Object.fromEntries(
        listNames(progress?.customLists).map((name) => [name, true]),
      ),
      updatedAt: updatedAt && Math.floor(updatedAt / 1000),
      createdAt: createdAt && Math.floor(createdAt / 1000),
    },
  };
}

let last: { catalog?: CatalogDoc; progress?: ProgressDoc; list: LocalManga[] } =
  { list: [] };

/**
 * Every local manga. The same docs return the same array, and a manga whose
 * data didn't change keeps its object, so a pull with no change renders nothing.
 */
export function localMangas(catalog?: CatalogDoc, progress?: ProgressDoc) {
  if (catalog === last.catalog && progress === last.progress) return last.list;
  const before = new Map(last.list.map((m) => [m.key, m]));
  const list = (catalog?.manga ?? []).map((entry) => {
    const next = toLocalManga(entry, progress?.manga[String(entry.id)]);
    const old = before.get(next.key);
    return old && JSON.stringify(old) === JSON.stringify(next) ? old : next;
  });
  const same =
    list.length === last.list.length &&
    list.every((m, i) => m === last.list[i]);
  last = { catalog, progress, list: same ? last.list : list };
  return last.list;
}

/** Whether a local manga is in the custom list named like `name`. */
export const inLocalList = (manga: LocalManga, name: string) =>
  manga.lists.some((list) => sameList(list, name));
