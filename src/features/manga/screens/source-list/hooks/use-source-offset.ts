import { useValue } from "@legendapp/state/react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  chapterOffset,
  chapterOffsets$,
  hasPrequels,
} from "@/features/manga/state/season-offsets";

/**
 * The source's offset for the page read last, and whether its menu offers
 * to change it: the manga has a prequel, or the source an offset of its own.
 */
export function useSourceOffset(mangaKey: string, sourceId: string) {
  const mangaId = Number(mangaKey);
  const offset = useValue(() => {
    const title = chapters$[chaptersKey(mangaKey, sourceId)].manga.title.get();
    return title === undefined ? 0 : chapterOffset(mangaId, sourceId, title);
  });
  const editable = useValue(
    () =>
      hasPrequels(mangaId) ||
      chapterOffsets$[mangaKey][sourceId].get() !== undefined,
  );
  return { offset, editable };
}
