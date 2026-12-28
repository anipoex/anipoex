import { useFragment } from "@apollo/client/react";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { Pressable, View } from "react-native";
import { LegendList } from "@/components/layout/legend-list";
import { Icon, Icons } from "@/components/ui/icon";
import { PRESS } from "@/components/ui/press";
import { cardLabel } from "@/features/home/utils/read-next-card";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import {
  type ScoreBand,
  scoreBand,
} from "@/features/manga/utils/community-stats";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { useRailScroll } from "../../hooks/use-rail-scroll";
import { SectionActions } from "../section-actions";
import { SectionPlaceholder } from "../section-placeholder";
import { TOP_RATED_NOTE } from "./constants";
import {
  type ReadNextCardValues,
  useReadNextCards,
} from "./hooks/use-read-next-cards";

export interface ReadNextSectionProps {
  title: string;
}

const BAND_TEXT: Record<ScoreBand, string> = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

/** Wide cards with why each is suggested; See all is the search they came from. */
export function ReadNextSection({ title }: ReadNextSectionProps) {
  const { cards, loading, seeAll, hint } = useReadNextCards();
  const { isAtLeast } = useBreakpoint();
  const { ref, scroll, edges$ } = useRailScroll();
  if (loading) return <SectionPlaceholder id="because" />;
  if (!cards.length) return null;

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{title}</Frame.Title>
        {hint && <Frame.Description>{TOP_RATED_NOTE}</Frame.Description>}
        <SectionActions
          title={title}
          params={seeAll}
          onScroll={isAtLeast("sm") ? scroll : undefined}
          edges$={edges$}
        />
      </Frame.Header>
      <Frame.Panel>
        <LegendList
          ref={ref}
          horizontal
          data={cards}
          keyExtractor={(card) => String(card.id)}
          estimatedItemSize={320}
          recycleItems
          columnWrapperStyle={{ gap: 12 }}
          // The last card keeps the gap after it: 4 + 12 ends like the start.
          contentContainerClassName="py-4 ps-4 pe-1"
          className="min-h-50 min-w-0"
          renderItem={({ item }) => (
            <View className="h-42 w-80">
              <ReadNextCard {...item} />
            </View>
          )}
        />
      </Frame.Panel>
    </Frame>
  );
}

/** The button sits beside the pressable, never inside: a button can't nest. */
const ReadNextCard = memo(function ReadNextCard(card: ReadNextCardValues) {
  const router = useRouter();
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: { __typename: "Media", id: card.id },
  });
  const title = data.title?.userPreferred ?? "";

  return (
    <View className="relative h-full">
      <Pressable
        role="link"
        aria-label={cardLabel(title, card)}
        onPress={() => router.push(mangaHref(mangaKey("anilist", card.id)))}
        className={cn(
          "bg-secondary hover:bg-secondary/80 h-full flex-row gap-3 rounded-2xl p-3",
          PRESS,
        )}
      >
        <Image
          source={data.coverImage?.medium}
          contentFit="cover"
          className="aspect-2/3 w-16 self-start rounded-sm"
          style={{ backgroundColor: data.coverImage?.color ?? undefined }}
        />
        <View className="min-w-0 flex-1 gap-1 pb-9">
          <Typography type="small" weight="semibold" numberOfLines={2}>
            {title}
          </Typography>
          <Typography type="body-xs" muted numberOfLines={2}>
            {card.why}
          </Typography>
          <View className="flex-row items-center gap-2">
            {card.score != null && (
              <View className="flex-row items-center gap-0.5">
                <Icon
                  name={Icons.star}
                  size={12}
                  className={BAND_TEXT[scoreBand(card.score)]}
                />
                <Typography
                  type="body-xs"
                  weight="semibold"
                  className={BAND_TEXT[scoreBand(card.score)]}
                >
                  {card.score}%
                </Typography>
              </View>
            )}
            {card.members && (
              <Typography type="body-xs" muted numberOfLines={1}>
                {card.members}
              </Typography>
            )}
          </View>
          {card.rank && (
            <Typography type="body-xs" muted numberOfLines={1}>
              {card.rank}
            </Typography>
          )}
        </View>
      </Pressable>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Add ${title} to Planning`}
        onClick={() => void addToPlanning(card.id)}
        className="absolute start-[88px] bottom-3"
      >
        <Icon name={Icons.add} size={14} />
        Add to Planning
      </Button>
    </View>
  );
});
