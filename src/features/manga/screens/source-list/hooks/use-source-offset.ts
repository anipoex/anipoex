import { useValue } from "@legendapp/state/react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  chapterOffset,
  chapterOffsets$,
  hasPrequels,
  onlyEarlier,
} from "@/features/manga/state/season-offsets";

/**
 * The source's offset for the page read last, whether it leaves that page
 * only earlier seasons, and whether its menu offers to change it: the manga
 * has a prequel, or the source an offset of its own.
 */
export function useSourceOffset(mangaKey: string, sourceId: string) {
  const mangaId = Number(mangaKey);
  const offset = useValue(() => {
    const page = chapters$[chaptersKey(mangaKey, sourceId)].get();
    return page
      ? chapterOffset(mangaId, sourceId, page.manga.title, page.chapters)
      : 0;
  });
  const earlier = useValue(() => {
    const page = chapters$[chaptersKey(mangaKey, sourceId)].get();
    return !!page && onlyEarlier(offset, page.manga.title, page.chapters);
  });
  const editable = useValue(
    () =>
      hasPrequels(mangaId) ||
      chapterOffsets$[mangaKey][sourceId].get() !== undefined,
  );
  return { offset, earlier, editable };
}
