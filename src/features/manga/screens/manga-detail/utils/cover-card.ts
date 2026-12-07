import type { MangaStatsFragment } from "@/features/manga/graphql/manga-fragments.generated";
import { communityCard } from "@/features/manga/utils/community-card";
import type { MangaDetail } from "@/features/manga/utils/to-detail";

/** The cover's community badges, as search shows them, and its spoken label. */
export function coverCard(manga: MangaDetail) {
  const { props, spoken } = communityCard({
    weightedScore: manga.weightedScore,
    popularity: manga.popularity,
    rankings: manga.rankings as MangaStatsFragment["rankings"],
  });
  const title = manga.title?.userPreferred;
  return {
    ...props,
    accessibilityLabel: title ? `${title}, ${spoken}` : spoken,
  };
}
