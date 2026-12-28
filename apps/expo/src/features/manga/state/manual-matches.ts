import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import type { MangaKey } from "../utils/manga-key";

/** A source's page for a manga that the user picked from a title search. */
export interface ManualMatch {
  url: string;
  title: string;
  thumbnailUrl: string | null;
  /** The source's data for the manga; absent on older matches. */
  memo?: string | null;
  /**
   * Taken because its title equals one another source's manual match taught,
   * not picked by the user.
   */
  by?: "title";
}

/** Per manga and source, the page set by hand; read before a title search. */
export const manualMatches$ = observable<
  Record<string, Record<string, ManualMatch>>
>({});

syncObservable(manualMatches$, {
  persist: { name: "source-manual-matches", plugin: ObservablePersist },
});

export const readManual = (key: MangaKey, sourceId: string) =>
  manualMatches$[key][sourceId].peek();

export const setManual = (
  key: MangaKey,
  sourceId: string,
  match: ManualMatch,
) => manualMatches$[key][sourceId].set(match);

/**
 * The matcher also takes these titles on the manga's other sources. Tracked, so
 * a title menu in a `Computed` lists a new match.
 */
export const manualTitles = (key: MangaKey, except?: string) =>
  Object.entries(manualMatches$[key].get() ?? {})
    // A page taken by title repeats a known title: it teaches nothing, and
    // would keep teaching a wrong pick after the user removed it.
    .filter(([sourceId, match]) => sourceId !== except && match.by !== "title")
    .map(([, match]) => match.title);

export const clearManual = (key: MangaKey, sourceId: string) =>
  manualMatches$[key][sourceId].delete();
