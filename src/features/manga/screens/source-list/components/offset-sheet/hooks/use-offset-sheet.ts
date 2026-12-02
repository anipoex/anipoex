import { observable } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import { useEffect, useState } from "react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  autoOffset,
  chapterOffsets$,
  setChapterOffset,
} from "@/features/manga/state/season-offsets";
import { mediaKey } from "@/features/manga/utils/msu";
import type { Source } from "@/features/manga/utils/source";

/** The source whose offset the sheet edits; beside the list, not in a row. */
export const offsetSource$ = observable<Pick<Source, "id" | "name"> | null>(
  null,
);

export const openOffsetSheet = (source: Pick<Source, "id" | "name">) =>
  offsetSource$.set({ id: source.id, name: source.name });

export const OFFSET_TITLE = "Chapter offset";
export const OFFSET_LABEL = "Chapters before this season";

/** The offset being edited: the source's own, else what its page title gives. */
export function useOffsetSheet(mangaId: number) {
  const source = useValue(offsetSource$);
  // A list left with the sheet open (web's back) would reopen it on the next.
  useEffect(() => () => offsetSource$.set(null), []);
  // Taken on each open and kept while the sheet closes, or it shows 0.
  const [draft, setDraft] = useState({ source, value: 0, custom: false });
  const shown = source ?? draft.source;
  const sourceId = shown?.id;
  const pageTitle = useValue(() =>
    sourceId
      ? chapters$[chaptersKey(mangaId, sourceId)].get()?.manga.title
      : undefined,
  );
  const auto = useValue(() => (pageTitle ? autoOffset(mangaId, pageTitle) : 0));
  const own = useValue(() =>
    sourceId ? chapterOffsets$[mediaKey(mangaId)][sourceId].get() : undefined,
  );
  if (source && draft.source !== source)
    setDraft({ source, value: own ?? auto, custom: own !== undefined });
  const { value, custom } =
    draft.source === shown
      ? draft
      : { value: own ?? auto, custom: own !== undefined };

  const close = () => offsetSource$.set(null);
  return {
    open: !!source,
    name: shown?.name ?? "",
    value,
    /** A step off the automatic value makes it the user's own. */
    setValue: (next: number) =>
      setDraft({
        ...draft,
        value: next,
        custom: own !== undefined || next !== auto,
      }),
    custom,
    /** Where the value comes from, for the line under the stepper. */
    origin: custom
      ? "Set by you."
      : auto > 0
        ? `Automatic: this page carries a prequel's title (${auto} chapters).`
        : "Automatic: no prequel's title on this page.",
    autoLabel: `Use automatic (${auto > 0 ? auto : "none"})`,
    /** Back to what the page title gives; OK saves it. */
    backToAutomatic: () => setDraft({ ...draft, value: auto, custom: false }),
    dirty: custom ? value !== own : own !== undefined,
    close,
    confirm: () => {
      if (sourceId)
        setChapterOffset(mangaId, sourceId, custom ? value : undefined);
      close();
    },
  };
}

/** "Chapter 82 here is chapter 1 on AniList", or that numbers match. */
export const offsetExample = (offset: number) =>
  offset > 0
    ? `Chapter ${offset + 1} here is chapter 1 on AniList.`
    : "Chapters here are numbered as on AniList.";
