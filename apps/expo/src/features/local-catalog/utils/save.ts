import {
  type FuzzyDateInput,
  MediaListStatus,
} from "@/graphql/types.generated";
import {
  asObject,
  isLiveEntry,
  type ProgressDoc,
  type ProgressEntry,
  parseProgress,
  serializeProgress,
} from "./files";

/** A save of a local manga's list data; the score is out of 100. */
export interface LocalChange {
  status?: MediaListStatus;
  progress: number;
  score: number;
  /** Left out when unchanged; a null date erases it. */
  startedAt?: FuzzyDateInput;
  completedAt?: FuzzyDateInput;
  /** Left out when unchanged; replaces the whole set. */
  customLists?: string[];
  /** Its ids on other sites the user confirmed (`{ anilist: "1" }`); null drops one. */
  links?: Record<string, string | null>;
}

const DATES = ["startedAt", "completedAt"] as const;

/** As the file writes it (sorted keys, no nulls), the time aside. */
const written = (entry: ProgressEntry | undefined) =>
  serializeProgress({
    ...parseProgress(""),
    manga: entry ? { e: { ...entry, updatedAt: 0 } } : {},
  });

const sameEntry = (a: ProgressEntry | undefined, b: ProgressEntry) =>
  written(a) === written(b);

function withEntry(doc: ProgressDoc, key: string, next: ProgressEntry) {
  if (sameEntry(doc.manga[key], next)) return doc;
  return { ...doc, manga: { ...doc.manga, [key]: next } };
}

/**
 * The progress file with `change` saved under `key` (a catalog id or a
 * `<tracker>:<id>`); the same doc when nothing changed. Fields it doesn't set
 * (another app's) are kept.
 */
export function applySave(
  doc: ProgressDoc,
  key: string,
  change: LocalChange,
  now: number,
): ProgressDoc {
  const { deletedAt, movedTo: _, ...prev } = doc.manga[key] ?? {};
  const [tracker = "", trackerId] = key.split(":");
  const next: ProgressEntry = {
    ...prev,
    // As AniList does, a manga saved with no status starts as Reading.
    status: change.status ?? prev.status ?? MediaListStatus.Current,
    progress: change.progress,
    updatedAt: now,
    // Saved over a move: the merge lets it beat that tombstone.
    ...(deletedAt != null && { revives: deletedAt }),
  };
  if (change.score) next.score = change.score;
  else delete next.score;
  for (const field of DATES) {
    const date = change[field];
    if (date === undefined) continue;
    if (date.year == null && date.month == null && date.day == null)
      delete next[field];
    else
      next[field] = {
        year: date.year ?? null,
        month: date.month ?? null,
        day: date.day ?? null,
      };
  }
  if (change.customLists) next.customLists = [...change.customLists];
  // A tracker's entry names its own id among the manga's tracker ids.
  if (trackerId || change.links) {
    const trackers: Record<string, unknown> = {
      ...asObject(prev.trackers),
      ...change.links,
      ...(trackerId && { [tracker]: trackerId }),
    };
    for (const [site, id] of Object.entries(trackers))
      if (id === null) delete trackers[site];
    next.trackers = trackers;
  }
  return withEntry(doc, key, next);
}

/**
 * Takes `key`'s manga off every list: status and lists go, the progress,
 * score and dates stay for when it's added back.
 */
export function applyRemove(
  doc: ProgressDoc,
  key: string,
  now: number,
): ProgressDoc {
  const prev = doc.manga[key];
  if (!isLiveEntry(prev)) return doc;
  const { status: _status, customLists: _lists, ...rest } = prev;
  return withEntry(doc, key, { ...rest, updatedAt: now });
}

/** One field as the file writes it: a pulled copy sorts keys and drops nulls. */
const same = (field: string, a: unknown, b: unknown) =>
  written({ updatedAt: 0, [field]: a }) ===
  written({ updatedAt: 0, [field]: b });

/**
 * Undoes a save that turned `before` into `after`, on the record as it is
 * `now`. The fields it changed go back together, so a status never loses its
 * dates; undefined when one changed since (a sync) and nothing is undone.
 */
export function undoSave(
  now: ProgressEntry | undefined,
  before: ProgressEntry | undefined,
  after: ProgressEntry,
  time: number,
): ProgressEntry | undefined {
  if (!now) return undefined;
  const fields = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
  fields.delete("updatedAt");
  const changed = [...fields].filter(
    (field) => !same(field, before?.[field], after[field]),
  );
  if (!changed.length) return now;
  if (changed.some((field) => !same(field, now[field], after[field])))
    return undefined;
  const next: ProgressEntry = { ...now, updatedAt: time };
  // A record the save made stays, emptied: a missing one is merged back in.
  for (const field of changed) {
    if (before?.[field] === undefined) delete next[field];
    else next[field] = before[field];
  }
  return next;
}
