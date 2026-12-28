import { useValue } from "@legendapp/state/react";
import { titleSearch$ } from "@/features/manga/state/title-search";
import type { MangaKey } from "@/features/manga/utils/manga-key";

/**
 * Whether the source searches by title; read in its own row, so a toggle
 * re-renders that row only.
 */
export const useSearching = (mangaKey: MangaKey, sourceId: string) =>
  useValue(() => titleSearch$[mangaKey][sourceId].get() !== undefined);
