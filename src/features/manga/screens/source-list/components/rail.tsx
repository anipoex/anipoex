import { memo } from "react";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import type { Source } from "@/features/manga/utils/source";
import { useSearching } from "../hooks/use-searching";
import type { SourceActions } from "../hooks/use-source-actions";
import { RailContent } from "./rail-content";

export interface RailProps {
  mangaKey: MangaKey;
  mangaId: number;
  source: Source;
  actions: SourceActions;
  /**
   * The row's state, for the rail's fill and closing corners.
   * @platform android
   */
  selected?: boolean;
  /** @platform android */
  last?: boolean;
}

/** A source's title results under its row, while it searches. */
export const Rail = memo(function Rail(props: RailProps) {
  return useSearching(props.mangaKey, props.source.id) ? (
    <RailContent {...props} />
  ) : null;
});
