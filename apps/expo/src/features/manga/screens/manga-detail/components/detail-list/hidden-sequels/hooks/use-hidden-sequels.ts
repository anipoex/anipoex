import { batch } from "@legendapp/state";
import { useMemo } from "react";
import { unhideSequel } from "@/features/manga/state/next-seasons";
import { hiddenRow, hiddenSequels } from "@/features/manga/utils/season-card";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useNextSeasons } from "../../../../hooks/use-next-seasons";

/** The sequels hidden from the card, and Show, which brings them back to it. */
export function useHiddenSequels(manga: MangaDetail) {
  const next = useNextSeasons(manga);
  return useMemo(() => {
    const sequels = hiddenSequels(next.seasons, next.listed, next.hidden);
    if (!sequels.length) return undefined;
    return {
      sequels,
      ...hiddenRow(sequels.map((s) => s.title)),
      show: () =>
        batch(() => {
          for (const s of sequels) unhideSequel(s.id);
        }),
    };
  }, [next]);
}
