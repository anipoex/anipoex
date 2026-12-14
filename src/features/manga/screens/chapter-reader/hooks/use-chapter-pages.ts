import { useCallback, useEffect, useRef, useState } from "react";
import { chapterPages } from "@/features/downloads/utils/open-download";
import type { SourcePage } from "@/features/extensions";

interface State {
  /** The chapter these pages belong to. */
  chapterUrl?: string;
  pages: SourcePage[];
  loading: boolean;
  error: string | null;
}

const EMPTY: State = { pages: [], loading: false, error: null };
const LOADING: State = { pages: [], loading: true, error: null };

/**
 * The chapter's page images, from its download when it has one; reloads when the chapter
 * changes, nothing is persisted.
 */
export function useChapterPages(
  mangaId: number,
  sourceId: string | undefined,
  chapterUrl: string | undefined,
  memo: string | undefined,
) {
  const [state, setState] = useState<State>(EMPTY);
  const ticket = useRef(0);

  // A reload keeps the pages so the reader stays put; a new chapter clears.
  const load = useCallback(
    async (reset: boolean) => {
      const current = ++ticket.current;
      if (!sourceId || !chapterUrl) {
        setState(EMPTY);
        return;
      }
      setState((prev) => ({
        chapterUrl,
        pages: reset ? [] : prev.pages,
        loading: true,
        error: null,
      }));
      try {
        const pages = await chapterPages(mangaId, sourceId, chapterUrl, memo);
        if (current === ticket.current)
          setState({ chapterUrl, pages, loading: false, error: null });
      } catch (error) {
        // A failed reload keeps its pages; a failed first load has none.
        if (current === ticket.current)
          setState((prev) => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : String(error),
          }));
      }
    },
    [mangaId, sourceId, chapterUrl, memo],
  );

  useEffect(() => {
    load(true);
  }, [load]);

  const reload = useCallback(() => load(false), [load]);

  // Until the effect runs, the state holds the previous chapter (or nothing):
  // never hand those pages out.
  const { pages, loading, error } =
    state.chapterUrl === chapterUrl ? state : LOADING;
  return { pages, loading, error, reload };
}
