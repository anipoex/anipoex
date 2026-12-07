import type { Chapter } from "@/features/manga/utils/to-chapters";
import type { ChapterItemProps } from "../../chapter-item";

export type SeasonGroupProps = Pick<
  ChapterItemProps,
  "manga" | "source" | "entryId" | "continue$"
> & {
  title: string;
  chapters: Chapter[];
  /**
   * Over the season's chapters, so the gap goes below it.
   * @platform android
   */
  above?: boolean;
};

/** Web lists another season's rows in the list itself (`SeasonRow`). */
export function SeasonGroup(_props: SeasonGroupProps) {
  return null;
}
