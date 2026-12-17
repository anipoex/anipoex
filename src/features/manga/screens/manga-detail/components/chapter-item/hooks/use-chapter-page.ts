import { useValue } from "@legendapp/state/react";
import { readingPositions$ } from "@/features/manga/state/reading-positions";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { pageLabel } from "@/features/manga/utils/reading-position";

/** "Page 8 of 40" on the chapter being read; a save re-renders only its row. */
export const useChapterPage = (
  manga: MangaKey,
  sourceId: string | undefined,
  chapterId: string,
) =>
  useValue(() =>
    pageLabel(readingPositions$[manga].get(), sourceId, chapterId),
  );
