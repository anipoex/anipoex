import { useValue } from "@legendapp/state/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import {
  installed$,
  type SourceChapter,
  toSources,
} from "@/features/extensions";
import {
  chapters$,
  chaptersKey,
  readChapters,
  setChapters,
} from "@/features/manga/state/chapters";
import { showLast } from "@/features/manga/state/next-seasons";
import {
  probes$,
  recordProbe,
  rejectPrequelPage,
} from "@/features/manga/state/probes";
import {
  chapterOffset,
  countWith,
  seasonEnd,
} from "@/features/manga/state/season-offsets";
import { deselectSource } from "@/features/manga/state/source";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage";
import { fetchChapters } from "@/features/manga/utils/fetch-chapters";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import type { SourceMatch } from "@/features/manga/utils/source-match";
import { type Chapter, toChapters } from "@/features/manga/utils/to-chapters";
import { network$ } from "@/state/network";

interface State {
  /** The source and page these chapters belong to. */
  key?: string;
  /** As the source lists them: the rows follow a change of offset. */
  chapters: SourceChapter[];
  loading: boolean;
  error: string | null;
}

const EMPTY: State = { chapters: [], loading: false, error: null };
const LOADING: State = { chapters: [], loading: true, error: null };
const NONE: Chapter[] = [];

/**
 * The matched manga's chapters in its source: the stored list (fetched again
 * when its probe saw more), else fetched and stored; `refresh` fetches again.
 */
export function useSourceChapters(
  manga: MangaKey | null,
  match: SourceMatch | undefined,
) {
  const [state, setState] = useState<State>(EMPTY);
  const ticket = useRef(0);
  // The entry this hook wrote last, so its own write isn't shown twice.
  const written = useRef<StoredChapters>(undefined);
  const sourceId = match?.sourceId;
  const url = match?.manga?.url;
  const title = match?.manga?.title;
  const memo = match?.manga?.memo;
  const key =
    sourceId && url !== undefined && title !== undefined
      ? `${sourceId} ${url}`
      : undefined;

  // A refresh keeps the rows on screen, even when it fails; a new match
  // clears the previous manga's.
  const load = useCallback(
    async (reset: boolean) => {
      const current = ++ticket.current;
      if (!manga || !sourceId || url === undefined || title === undefined) {
        setState(EMPTY);
        return;
      }
      setState((prev) => ({
        key,
        chapters: reset ? [] : prev.chapters,
        loading: true,
        error: null,
      }));
      const source = {
        id: sourceId,
        name:
          toSources(installed$.peek(), { all: true }).find(
            ({ id }) => id === sourceId,
          )?.name ?? sourceId,
      };
      const page = { url, title };
      // A stored list behind its source's probe: fetched again, quietly.
      let behind = false;
      if (reset) {
        const stored = await readChapters(manga, sourceId);
        if (current !== ticket.current) return;
        if (stored?.manga.url === url) {
          // Stored before the rule, or before the offset that makes it so.
          if (rejectPrequelPage(manga, source, page, stored.chapters)) {
            deselectSource(manga, sourceId);
            return;
          }
          // Probes sync and lists don't: another device may have seen more.
          const probe = probes$[manga][sourceId].peek();
          const count = countWith(manga, sourceId, title, stored.chapters);
          const rows = toChapters(
            stored.chapters,
            title,
            count.offset,
            count.end,
          );
          const latest = Math.max(0, ...rows.map((chapter) => chapter.number));
          behind = !!probe?.matched && probe.latest > latest;
          setState({
            key,
            chapters: stored.chapters,
            loading: behind,
            error: null,
          });
          if (!behind) return;
        }
      }
      try {
        const { chapters } = await fetchChapters(sourceId, {
          url,
          title,
          memo,
        });
        if (rejectPrequelPage(manga, source, page, chapters)) {
          // A later pick (a page set meanwhile) stands.
          if (current === ticket.current) deselectSource(manga, sourceId);
          return;
        }
        // A refresh keeps the cover a scan stored for the same page.
        const kept = chapters$[chaptersKey(manga, sourceId)].peek()?.manga;
        const thumbnailUrl = kept?.url === url ? kept.thumbnailUrl : undefined;
        written.current = {
          manga: { url, title, thumbnailUrl, memo },
          chapters,
        };
        setChapters(manga, sourceId, written.current);
        const count = countWith(manga, sourceId, title, chapters);
        recordProbe(manga, source, {
          chapters: toChapters(chapters, title, count.offset, count.end),
          ...count,
        });
        if (current === ticket.current)
          setState({ key, chapters, loading: false, error: null });
      } catch (error) {
        recordProbe(manga, source, { error });
        if (current !== ticket.current) return;
        const message = error instanceof Error ? error.message : String(error);
        if (!reset && network$.online.peek())
          toast.error("Couldn't refresh chapters");
        setState((prev) => ({
          key,
          chapters: reset && !behind ? [] : prev.chapters,
          loading: false,
          error: message,
        }));
      }
    },
    [manga, sourceId, url, title, memo, key],
  );

  useEffect(() => {
    load(true);
  }, [load]);

  // A scan stores a newer list for this source: the rows follow it.
  useEffect(() => {
    if (!manga || !sourceId || url === undefined || title === undefined) return;
    return chapters$[chaptersKey(manga, sourceId)].onChange(
      ({ value, isFromSync }) => {
        if (isFromSync || value === written.current || value?.manga.url !== url)
          return;
        setState({
          key,
          chapters: value.chapters,
          loading: false,
          error: null,
        });
      },
    );
  }, [manga, sourceId, url, title, key]);

  const refresh = useCallback(() => load(false), [load]);

  // Until the effect runs, the state holds the previous match (or nothing):
  // never hand that out as loaded.
  const shown = state.key === key ? state : LOADING;
  const offset = useValue(() =>
    manga && sourceId && title !== undefined
      ? chapterOffset(manga, sourceId, title, shown.chapters)
      : 0,
  );
  const end = useValue(() => (manga ? seasonEnd(manga) : undefined));
  // By hand: the Compiler skips this hook (the try above), and new rows on
  // each render re-render every memo row.
  const rows = useMemo(() => {
    if (shown.chapters.length === 0)
      return { all: NONE, season: NONE, earlier: NONE, next: NONE };
    const all = toChapters(shown.chapters, title ?? "", offset, end);
    const earlier = all.filter((chapter) => chapter.prequel);
    const next = all.filter((chapter) => chapter.sequel);
    return earlier.length + next.length > 0
      ? {
          all,
          season: all.filter((chapter) => !chapter.prequel && !chapter.sequel),
          earlier: earlier.length > 0 ? earlier : NONE,
          next: next.length > 0 ? next : NONE,
        }
      : { all, season: all, earlier: NONE, next: NONE };
  }, [shown.chapters, title, offset, end]);
  const last = Math.floor(Math.max(0, ...rows.next.map((c) => c.sequel ?? 0)));
  useEffect(() => {
    if (manga && last && sourceId) showLast(manga, sourceId, last);
  }, [manga, sourceId, last]);
  return {
    ...shown,
    chapters: rows.all,
    /** This manga's rows, and the prequel's and sequel's apart. */
    season: rows.season,
    earlier: rows.earlier,
    next: rows.next,
    /** Fetching again with the rows on screen: a refresh, or a stale list. */
    refreshing: shown.loading && shown.chapters.length > 0,
    refresh,
  };
}
