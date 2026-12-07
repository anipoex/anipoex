import { Icons } from "@/components/ui/icon";
import type { MangaCardProps } from "@/features/manga/components/manga-card";
import { MediaRankType } from "@/graphql/types.generated";
import { communityBadges } from "./community-stats";

/** A cover's community badges as `MangaCard` props, and how to say them. */
export function communityCard(...args: Parameters<typeof communityBadges>) {
  const { rank, score, members, spoken } = communityBadges(...args);
  const props: Pick<MangaCardProps, "rank" | "score" | "label" | "labelIcon"> =
    {
      rank: rank && {
        label: rank.label,
        icon:
          rank.type === MediaRankType.Rated ? Icons.topRated : Icons.popular,
      },
      score,
      label: members,
      labelIcon: Icons.person,
    };
  return { props, spoken };
}
