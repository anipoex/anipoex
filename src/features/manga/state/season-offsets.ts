import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import { mediaKey } from "../utils/msu";
import { pickMatch } from "../utils/source-match";

/** One prequel on AniList: its titles and chapters. */
export interface Prequel {
  id: number;
  titles: string[];
  chapters: number;
}

/**
 * Per manga, its prequels nearest first, up to the first with no chapter
 * total: a page numbering on from that one can't be counted.
 */
export const prequels$ = observable<Record<string, Prequel[]>>({});

/** Per manga and source, the chapters to take off its numbers, set by hand. */
export const chapterOffsets$ = observable<
  Record<string, Record<string, number>>
>({});

syncObservable(prequels$, {
  persist: { name: "prequels", plugin: ObservablePersist },
});
syncObservable(chapterOffsets$, {
  persist: { name: "chapter-offsets", plugin: ObservablePersist },
});

/** Calls `listener` with each manga whose offsets changed, not on load. */
export function onOffsetsChange(listener: (mangaKey: string) => void) {
  for (const offsets$ of [prequels$, chapterOffsets$])
    offsets$.onChange(({ changes, isFromPersist }) => {
      if (isFromPersist) return;
      const keys = changes.flatMap(({ path, valueAtPath }) =>
        path.length > 0
          ? [String(path[0])]
          : Object.keys((valueAtPath as object | undefined) ?? {}),
      );
      for (const key of new Set(keys)) listener(key);
    });
}

const versions = new Map<string, number>();
onOffsetsChange((key) => versions.set(key, (versions.get(key) ?? 0) + 1));

/**
 * Changes with the manga's offsets, so work that spans one (a scan) can tell
 * its numbers moved meanwhile.
 */
export const offsetsVersion = (mangaId: number) =>
  versions.get(mediaKey(mangaId)) ?? 0;

/**
 * Stores the manga's prequels when they changed; none removes them.
 * `stoppedAt`: the prequel the chain stopped at for lacking a total, which a
 * stored chain that knows it keeps (another device's fresher detail).
 */
export function setPrequels(
  mangaId: number,
  prequels: Prequel[],
  stoppedAt?: number,
) {
  const prequels$$ = prequels$[mediaKey(mangaId)];
  const stored = prequels$$.peek();
  const known =
    stoppedAt !== undefined &&
    stored?.[prequels.length]?.id === stoppedAt &&
    prequels.every((prequel, i) => prequel.id === stored[i].id);
  // A write of the same value would stamp a sync.
  if (known || JSON.stringify(stored) === JSON.stringify(prequels)) return;
  if (prequels.length > 0) prequels$$.set(prequels);
  else prequels$$.delete();
}

/** The manga's prequels. Tracked. */
function prequelsOf(mangaId: number) {
  const prequels = prequels$[mediaKey(mangaId)].get();
  // A record in an older shape (an unreleased build's) counts as none.
  return Array.isArray(prequels) ? prequels : [];
}

/** The prequels' titles to search by. Tracked. */
export const prequelTitles = (mangaId: number) =>
  prequelsOf(mangaId).flatMap(({ titles }) => titles);

/** Whether the manga has a prequel a page may number on from. Tracked. */
export const hasPrequels = (mangaId: number) => prequelsOf(mangaId).length > 0;

/** Whether the user set the source's offset. */
export const hasOwnOffset = (mangaId: number, sourceId: string) =>
  chapterOffsets$[mediaKey(mangaId)][sourceId].peek() !== undefined;

/** The offset the user set for the source; undefined follows the page title. */
export const setChapterOffset = (
  mangaId: number,
  sourceId: string,
  offset: number | undefined,
) => {
  const manga$ = chapterOffsets$[mediaKey(mangaId)];
  const own = manga$.peek() ?? {};
  if (offset !== undefined) manga$[sourceId].set(offset);
  else if (!(sourceId in own)) return;
  else if (Object.keys(own).length > 1) manga$[sourceId].delete();
  // No empty record to sync.
  else manga$.delete();
};

/**
 * On a page under a prequel's title, that prequel's chapters and those of the
 * prequels after it: the page holds them all and counts on. Else 0. Tracked.
 */
export function autoOffset(mangaId: number, pageTitle: string) {
  const prequels = prequelsOf(mangaId);
  const at = prequels.findIndex(
    ({ titles }) => pickMatch([{ title: pageTitle }], titles) !== null,
  );
  return prequels
    .slice(0, at + 1)
    .reduce((sum, { chapters }) => sum + chapters, 0);
}

/** The user's offset for the source, else the automatic one. Tracked. */
export const chapterOffset = (
  mangaId: number,
  sourceId: string,
  pageTitle: string,
) =>
  chapterOffsets$[mediaKey(mangaId)][sourceId].get() ??
  autoOffset(mangaId, pageTitle);
