import { observable } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import { useFocusEffect, useIsFocused, useRoute } from "expo-router";
import { useCallback, useState } from "react";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import {
  type AutoOffset,
  autoOffset,
  chapterOffsets$,
  onlyEarlier,
  setChapterOffset,
} from "@/features/manga/state/season-offsets";
import { mangaKey } from "@/features/manga/utils/manga-key";
import type { Source } from "@/features/manga/utils/source";

type OffsetSource = Pick<Source, "id" | "name"> & {
  /** The route that opened it: the detail and the source list both hold a sheet. */
  owner: string;
  mangaId: number;
};

/** The source whose offset the sheet edits; beside the list, not in a row. */
const offsetSource$ = observable<OffsetSource | null>(null);

/** Opens the sheet on this screen, for its manga. */
export function useOpenOffsetSheet(mangaId: number) {
  const { key } = useRoute();
  return (source: Pick<Source, "id" | "name">) =>
    offsetSource$.set({
      owner: key,
      mangaId,
      id: source.id,
      name: source.name,
    });
}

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
  const { key } = useRoute();
  const manga = mangaKey("anilist", mangaId);
  const stored = useValue(offsetSource$);
  const source =
    stored?.owner === key && stored.mangaId === mangaId ? stored : null;
  const focused = useIsFocused();
  // A close from code (a blur) never calls onDismiss, so a screen left with
  // its sheet open would reopen it on return.
  useFocusEffect(
    useCallback(
      () => () => {
        if (offsetSource$.peek()?.owner === key) offsetSource$.set(null);
      },
      [key],
    ),
  );
  // Taken on each open and kept while the sheet closes, or it shows 0.
  const [draft, setDraft] = useState({ source, value: 0, custom: false });
  const shown = source ?? draft.source;
  const sourceId = shown?.id;
  // A string, as useValue re-renders on every new object.
  const autoKey = useValue(() => {
    const page = sourceId && chapters$[chaptersKey(manga, sourceId)].get();
    return JSON.stringify(
      page ? autoOffset(manga, page.manga.title, page.chapters) : NO_PAGE,
    );
  });
  const automatic = JSON.parse(autoKey) as AutoOffset;
  const auto = automatic.offset;
  const own = useValue(() =>
    sourceId ? chapterOffsets$[manga][sourceId].get() : undefined,
  );
  if (source && draft.source !== source)
    setDraft({ source, value: own ?? auto, custom: own !== undefined });
  const { value, custom } =
    draft.source === shown
      ? draft
      : { value: own ?? auto, custom: own !== undefined };

  // Re-run on each render, with the value as it is being edited.
  const earlier = useValue(() => {
    const page = sourceId && chapters$[chaptersKey(manga, sourceId)].get();
    return !!page && onlyEarlier(value, page.manga.title, page.chapters);
  });

  const close = () => offsetSource$.set(null);
  return {
    open: !!source && focused,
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
        setChapterOffset(manga, sourceId, custom ? value : undefined);
      close();
    },
  };
}

/** "Chapter 82 here is chapter 1 on AniList", or that numbers match. */
const offsetExample = (offset: number) =>
  offset > 0
    ? `Chapter ${offset + 1} here is chapter 1 on AniList.`
    : "Chapters here are numbered as on AniList.";
