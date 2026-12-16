import { observable } from "@legendapp/state";
import type { MangaKey } from "../utils/manga-key";
import type { Source } from "../utils/source";

export interface ContinueReading {
  key: MangaKey;
  chapterId: string;
  number: number;
  title: string;
  /** False before the first chapter: the action reads "Start reading". */
  started: boolean;
  source?: Source;
}

/** Set while a detail with a next chapter is focused, for the iOS accessory. */
export const continueReading$ = observable<ContinueReading | null>(null);
