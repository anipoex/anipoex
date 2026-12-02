import type { Chapter } from "./to-chapters";

export type ContinueKind = "continue" | "start" | "pick";

export const CONTINUE_LABEL: Record<ContinueKind, string> = {
  continue: "Continue",
  start: "Start reading",
  pick: "Pick a source",
};

/** `c.N` in our labels (rows keep the source's title); none when unnumbered. */
export const chapterBadge = (number: number | undefined) =>
  number !== undefined && number >= 0 ? `c.${number}` : undefined;

/** A row's meta: its date and page, and AniList's number when it differs. */
export const chapterMeta = (chapter: Chapter, page?: string) =>
  [
    chapter.renumbered ? `c.${chapter.number} on AniList` : undefined,
    chapter.date,
    page,
  ]
    .filter(Boolean)
    .join(" · ");

/** The accessibility label, the chapter spelled out. */
export const continueDescription = (
  action: { chapter?: Chapter },
  label: string,
) =>
  action.chapter && action.chapter.number >= 0
    ? `${label}, chapter ${action.chapter.number}`
    : label;
