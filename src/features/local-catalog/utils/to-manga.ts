import type { MangaTrackingFragment } from "@/features/manga/graphql/manga-fragments.generated";
import { sameList } from "@/features/manga/utils/custom-lists";
import {
  mangaKey,
  parseMangaKey,
  type SourceKey,
} from "@/features/manga/utils/manga-key";
import type {
  EntryFields,
  MangaEntry,
} from "@/features/manga/utils/to-entries";
import {
  MediaListStatus,
  MediaStatus,
  type UserTitleLanguage,
} from "@/graphql/types.generated";
import {
  asObject,
  type CatalogDoc,
  type CatalogEntry,
  isLive,
  isLiveEntry,
  isLocalKey,
  isOwnKey,
  type ProgressDoc,
  type ProgressEntry,
} from "./files";
import { shownTitle } from "./shown-title";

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
export function listNames(value: unknown) {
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
  key: SourceKey = mangaKey("local", String(entry.id)),
  language?: UserTitleLanguage,
): LocalManga {
  const title = asObject(entry.title) ?? {};
  const cover = asObject(entry.coverImage) ?? {};
  const status = oneOf(MediaListStatus, progress?.status);
  const read = num(progress?.progress) ?? 0;
  const score = num(progress?.score);
  const updatedAt = num(progress?.updatedAt);
  const createdAt = num(progress?.createdAt);
  return {
    key,
    media: {
      __typename: "Media",
      id: entry.id,
      key,
      title: {
        __typename: "MediaTitle",
        userPreferred: shownTitle(title, language) ?? null,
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

/** Tracker entries' metadata: one of `sources` changes when an entry does. */
export interface TrackedEntries {
  sources: unknown[];
  /** The entry of `id` on `tracker`, or a stand-in until it's read. */
  entry(tracker: string, id: string): CatalogEntry;
}

let last: {
  catalog?: CatalogDoc;
  progress?: ProgressDoc;
  tracked?: unknown[];
  language?: UserTitleLanguage;
  list: LocalManga[];
} = { list: [] };

/** The progress file's entries of trackers anipoex saves to, as keys. */
function trackedKeys(progress?: ProgressDoc) {
  return Object.entries(progress?.manga ?? {}).flatMap(([file, entry]) => {
    if (isLocalKey(file) || !isOwnKey(file) || !isLiveEntry(entry)) return [];
    const key = parseMangaKey(file);
    return key ? [{ file, key }] : [];
  });
}

/**
 * Every manga kept in the catalog gist: its own, then those tracked from
 * another site. The same docs return the same array, and a manga whose data
 * didn't change keeps its object, so a pull with no change renders nothing.
 */
export function localMangas(
  catalog?: CatalogDoc,
  progress?: ProgressDoc,
  tracked?: TrackedEntries,
  language?: UserTitleLanguage,
) {
  if (
    catalog === last.catalog &&
    progress === last.progress &&
    language === last.language &&
    tracked?.sources.length === last.tracked?.length &&
    (tracked?.sources ?? []).every((source, i) => source === last.tracked?.[i])
  )
    return last.list;
  const before = new Map(last.list.map((m) => [m.key, m]));
  const keep = (next: LocalManga) => {
    const old = before.get(next.key);
    return old && JSON.stringify(old) === JSON.stringify(next) ? old : next;
  };
  const list = [
    ...(catalog?.manga ?? [])
      .filter(isLive)
      .map((entry) =>
        keep(
          toLocalManga(
            entry,
            progress?.manga[String(entry.id)],
            undefined,
            language,
          ),
        ),
      ),
    ...(tracked
      ? trackedKeys(progress).map(({ file, key }) => {
          const [tracker = "", id = ""] = file.split(":");
          return keep(
            toLocalManga(
              tracked.entry(tracker, id),
              progress?.manga[file],
              key as SourceKey,
              language,
            ),
          );
        })
      : []),
  ];
  const same =
    list.length === last.list.length &&
    list.every((m, i) => m === last.list[i]);
  last = {
    catalog,
    progress,
    tracked: tracked?.sources,
    language,
    list: same ? last.list : list,
  };
  return last.list;
}

/** Whether a local manga is in the custom list named like `name`. */
export const inLocalList = (manga: LocalManga, name: string) =>
  manga.lists.some((list) => sameList(list, name));

/**
 * The manga in your lists that is `key`: its own entry, or a local manga that
 * names it among its ids on other sites (`trackers`).
 */
export function holderOf(
  list: LocalManga[],
  progress: ProgressDoc | undefined,
  key: string,
) {
  const own = list.find((manga) => manga.key === key);
  if (own) return own;
  const [tracker = "", id] = key.split(":");
  if (!id) return undefined;
  const names = (trackers: unknown) =>
    String(asObject(trackers)?.[tracker] ?? "") === id;
  return list.find(
    (manga) =>
      manga.key.startsWith("local:") &&
      (names(manga.entry.trackers) ||
        names(progress?.manga[String(manga.entry.id)]?.trackers)),
  );
}
