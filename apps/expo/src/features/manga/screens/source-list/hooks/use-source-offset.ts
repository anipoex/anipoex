import { useValue } from "@legendapp/state/react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  chapterOffset,
  offsetEditable,
  onlyEarlier,
} from "@/features/manga/state/season-offsets";
import type { MangaKey } from "@/features/manga/utils/manga-key";

/**
 * `earlier`: the offset leaves the page read last only earlier seasons.
 * `editable`: the manga has a prequel, or the source an offset of its own.
 */
export function useSourceOffset(mangaKey: MangaKey, sourceId: string) {
  const offset = useValue(() => {
    const page = chapters$[chaptersKey(mangaKey, sourceId)].get();
    return page
      ? chapterOffset(mangaKey, sourceId, page.manga.title, page.chapters)
      : 0;
  });
  const earlier = useValue(() => {
    const page = chapters$[chaptersKey(mangaKey, sourceId)].get();
    return !!page && onlyEarlier(offset, page.manga.title, page.chapters);
  });
  const editable = useValue(() => offsetEditable(mangaKey, sourceId));
  return { offset, earlier, editable };
}
