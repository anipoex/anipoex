import { observable } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import { useEffect, useState } from "react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  type AutoOffset,
  autoOffset,
  chapterOffsets$,
  onlyEarlier,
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

const NO_PAGE: AutoOffset = { offset: 0, reason: "none" };

const EARLIER = "Nothing here is this season yet.";
const RESTARTS = new Set<AutoOffset["reason"]>(["restarts", "unsure"]);

/** The step that set the automatic offset, by its reason. */
const REASONS: Record<AutoOffset["reason"], (auto: AutoOffset) => string> = {
  none: () => "no earlier season to count.",
  after: ({ prequel, offset }) =>
    `AniList can't tell, and this page starts after ${prequel} (${offset} chapters).`,
  continues: ({ prequel, offset }) =>
    `numbering continues from ${prequel} (${offset} chapters).`,
  title: ({ prequel, offset }) =>
    `AniList can't tell, and this page carries ${prequel}'s title (${offset} chapters).`,
  prequel: ({ prequel, offset }) =>
    `this page ends where ${prequel} does (${offset} chapters).`,
  restarts: () => "numbering starts at 1 here.",
  unsure: () => "AniList can't tell yet, so numbering starts at 1 here.",
};

/** The offset being edited: the source's own, else the automatic one. */
export function useOffsetSheet(mangaId: number) {
  const source = useValue(offsetSource$);
  // A list left with the sheet open (web's back) would reopen it on the next.
  useEffect(() => () => offsetSource$.set(null), []);
  // Taken on each open and kept while the sheet closes, or it shows 0.
  const [draft, setDraft] = useState({ source, value: 0, custom: false });
  const shown = source ?? draft.source;
  const sourceId = shown?.id;
  // A string, as useValue re-renders on every new object.
  const autoKey = useValue(() => {
    const page = sourceId && chapters$[chaptersKey(mangaId, sourceId)].get();
    return JSON.stringify(
      page ? autoOffset(mangaId, page.manga.title, page.chapters) : NO_PAGE,
    );
  });
  const automatic = JSON.parse(autoKey) as AutoOffset;
  const auto = automatic.offset;
  const own = useValue(() =>
    sourceId ? chapterOffsets$[mediaKey(mangaId)][sourceId].get() : undefined,
  );
  if (source && draft.source !== source)
    setDraft({ source, value: own ?? auto, custom: own !== undefined });
  const { value, custom } =
    draft.source === shown
      ? draft
      : { value: own ?? auto, custom: own !== undefined };

  // Re-run on each render, with the value as it is being edited.
  const earlier = useValue(() => {
    const page = sourceId && chapters$[chaptersKey(mangaId, sourceId)].get();
    return !!page && onlyEarlier(value, page.manga.title, page.chapters);
  });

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
    /** Where the value comes from and what it makes of the page's numbers. */
    note: custom
      ? `Set by you. ${earlier ? EARLIER : offsetExample(value)}`
      : `Automatic: ${REASONS[automatic.reason](automatic)}${
          earlier
            ? ` ${EARLIER}`
            : // Those two already say the page starts at 1.
              RESTARTS.has(automatic.reason)
              ? ""
              : ` ${offsetExample(value)}`
        }`,
    autoLabel: `Use automatic (${auto > 0 ? auto : "none"})`,
    /** Back to the automatic value; OK saves it. */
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
const offsetExample = (offset: number) =>
  offset > 0
    ? `Chapter ${offset + 1} here is chapter 1 on AniList.`
    : "Chapters here are numbered as on AniList.";
