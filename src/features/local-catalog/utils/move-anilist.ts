import { accountName } from "@/features/manga/utils/custom-lists";
import {
  keyParts,
  type MangaKey,
  mangaKey,
} from "@/features/manga/utils/manga-key";
import { fromHundred } from "@/features/manga/utils/score-scale";
import type { SaveVariables } from "@/features/manga/utils/tracking-form";
import type {
  FuzzyDateInput,
  MediaListStatus,
  ScoreFormat,
} from "@/graphql/types.generated";
import type { CatalogDoc, ProgressDoc, ProgressEntry } from "./files";
import { type MoveKeep, moveEntry } from "./move";
import { listNames } from "./to-manga";

type Docs = { catalog: CatalogDoc; progress: ProgressDoc };

/** The AniList manga a move goes to, and the viewer's entry there if any. */
export type AnilistSide = {
  mediaId: number;
  entryId?: number;
  format: ScoreFormat;
};

/** What a move to AniList reaches AniList through; a fake in tests. */
export type AnilistWrites = {
  /** The account's custom lists, as AniList has them now. */
  names: () => Promise<string[]>;
  setNames: (names: string[]) => Promise<unknown>;
  save: (variables: SaveVariables) => Promise<unknown>;
};

const NO_DATE: FuzzyDateInput = { year: null, month: null, day: null };

const date = (value: unknown) =>
  value && typeof value === "object" ? (value as FuzzyDateInput) : NO_DATE;

export const listsOf = (entry: ProgressEntry | undefined) =>
  listNames(entry?.customLists);

/** The entry's list data as an AniList save: the whole entry, replaced. */
export function anilistSave(
  entry: ProgressEntry,
  { mediaId, entryId, format }: AnilistSide,
  lists = listsOf(entry),
): SaveVariables {
  return {
    ...(entryId ? { id: entryId } : undefined),
    mediaId,
    status: entry.status as MediaListStatus | undefined,
    progress: entry.progress ?? 0,
    score: entry.score ? fromHundred(entry.score, format) : 0,
    startedAt: date(entry.startedAt),
    completedAt: date(entry.completedAt),
    customLists: lists,
  };
}

/**
 * Saves `from`'s list data on AniList, lists it lacks created, unless AniList's
 * is kept; then the catalog with `from` tombstoned. A failed write throws.
 */
export async function moveToAnilist(
  {
    from,
    side,
    keep,
    now,
  }: { from: MangaKey; side: AnilistSide; keep: MoveKeep; now: number },
  { docs, anilist }: { docs: () => Docs | undefined; anilist: AnilistWrites },
) {
  const to = mangaKey("anilist", side.mediaId);
  const { source, id } = keyParts(from);
  const entry = docs()?.progress.manga[source === "local" ? id : from];
  if (keep === "from" && entry) {
    let lists = listsOf(entry);
    if (lists.length) {
      const names = await anilist.names();
      const missing = lists.filter((name) => !accountName(names, name));
      if (missing.length) await anilist.setNames([...names, ...missing]);
      // Filed under the account's spelling: AniList matches names exactly.
      lists = lists.map((name) => accountName(names, name) ?? name);
    }
    await anilist.save(anilistSave(entry, side, lists));
  }
  // Read again: the catalog may have synced while AniList answered.
  const current = docs();
  return current && moveEntry(current, from, to, now);
}
