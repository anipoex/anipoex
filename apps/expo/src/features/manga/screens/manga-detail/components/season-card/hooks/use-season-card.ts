import { useMemo } from "react";
import { toast } from "@/components/ui/toast";
import { hideSequel, unhideSequel } from "@/features/manga/state/next-seasons";
import {
  type SeasonCard,
  seasonCard,
} from "@/features/manga/utils/season-card";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useNextSeasons } from "../../../hooks/use-next-seasons";

export function useSeasonCard(manga: MangaDetail): SeasonCard | undefined {
  const next = useNextSeasons(manga);
  return useMemo(
    () => seasonCard(next.seasons, next.listed, next.hidden),
    [next],
  );
}

/**
 * Hides the sequel's suggestion everywhere, with an Undo. `title`: named in
 * the toast, where it has the room (wide web).
 */
export function hideWithUndo(sequel: number, title?: string) {
  hideSequel(sequel);
  toast(`Hidden. ${title ?? "It"} stays under Next season.`, {
    action: { label: "Undo", onAction: () => unhideSequel(sequel) },
  });
}
