import { type RefObject, useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import type { LegendListRef } from "@/components/layout/legend-list";
import {
  type ReadingPosition,
  savePosition,
} from "@/features/manga/state/reading-positions";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import { pageAt } from "../utils/page-at";

/** How long the page must stay put before it's saved. */
const SETTLE_MS = 800;

type Pending = { mangaKey: MangaKey } & Omit<ReadingPosition, "readAt">;

/**
 * A finished chapter isn't saved again: that would bring back the position
 * reaching its end removed.
 */
export function useSavePosition({
  mangaKey,
  sourceId,
  chapter,
  pages,
  listRef,
  finished,
}: {
  mangaKey: MangaKey | null;
  sourceId: string | undefined;
  chapter: Chapter | undefined;
  pages: number;
  listRef: RefObject<LegendListRef | null>;
  finished: (chapterId: string) => boolean;
}) {
  // Read at scroll time; the list is gone by the time an unmount saves.
  const pending = useRef<Pending | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFinished = useRef(finished);
  // A chapter loaded and left unscrolled fires no scroll: its top is saved.
  const top = useRef<Pending | undefined>(undefined);

  // A prequel's or sequel's chapter is no place in this manga: Continue
  // would keep it.
  const at = (place: { page: number; offset: number }): Pending | undefined =>
    mangaKey &&
    sourceId &&
    chapter &&
    !chapter.prequel &&
    !chapter.sequel &&
    pages > 0
      ? {
          mangaKey,
          sourceId,
          chapterId: chapter.id,
          number: chapter.number,
          scanlator: chapter.scanlator,
          pages,
          ...place,
        }
      : undefined;

  useEffect(() => {
    isFinished.current = finished;
    top.current = at({ page: 1, offset: 0 });
  });

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const scrolled = pending.current;
    pending.current = undefined;
    const position =
      // No chapter for a moment (a refresh) still keeps the scrolled place.
      scrolled && (!top.current || scrolled.chapterId === top.current.chapterId)
        ? scrolled
        : top.current;
    if (!position || isFinished.current(position.chapterId)) return;
    const { mangaKey: key, ...rest } = position;
    savePosition(key, rest);
  }, []);

  const onScroll = () => {
    const state = listRef.current?.getState();
    if (!state) return;
    // shortcut: a zoomed list's scroll is read as unzoomed; the page can be
    // off by one while zoomed in, fine until someone reads zoomed.
    const next = at(
      pageAt(state.scroll, pages, state.positionAtIndex, state.sizeAtIndex),
    );
    if (!next) return;
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SETTLE_MS);
  };

  // Leaving saves the page; a chapter change only follows a finished one.
  useEffect(() => flush, [flush]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") flush();
    });
    return () => sub.remove();
  }, [flush]);

  return onScroll;
}
