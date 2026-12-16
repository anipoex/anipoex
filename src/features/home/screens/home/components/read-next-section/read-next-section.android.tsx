import { useFragment } from "@apollo/client/react";
import {
  Box,
  Column,
  FilledTonalButton,
  LazyRow,
  Row,
} from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  combinedClickable,
  height,
  matchParentSize,
  padding,
  Shapes,
  semantics,
  size,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useRouter } from "expo-router";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Image } from "@/components/native/jetpack-compose/image";
import { SectionHeader } from "@/components/native/jetpack-compose/section-header";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { cardLabel } from "@/features/home/utils/read-next-card";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { scoreBand } from "@/features/manga/utils/community-stats";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { toRouteParams } from "@/features/manga/utils/search-params";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SectionPlaceholder } from "../section-placeholder";
import { TOP_RATED_NOTE } from "./constants";
import {
  type ReadNextCardValues,
  useReadNextCards,
} from "./hooks/use-read-next-cards";
import type { ReadNextSectionProps } from "./read-next-section";

const CARD_WIDTH = 296;
const CARD_HEIGHT = 184;

export function ReadNextSection({ title }: ReadNextSectionProps) {
  const router = useRouter();
  const m3 = useThemeM3Colors();
  const { cards, loading, seeAll, hint } = useReadNextCards();
  if (loading) return <SectionPlaceholder id="because" />;
  if (!cards.length) return null;

  return (
    <Column>
      <SectionHeader
        title={title}
        onShowAll={() =>
          router.push({
            pathname: "/search",
            params: toRouteParams(seeAll),
          })
        }
      />
      {hint && (
        <Text
          style={{ typography: "bodyMedium" }}
          color={m3.onSurfaceVariant}
          modifiers={[padding(GUTTER + 4, 0, GUTTER, 8)]}
        >
          {TOP_RATED_NOTE}
        </Text>
      )}
      <LazyRow
        horizontalArrangement={{ spacedBy: 8 }}
        contentPadding={{ start: GUTTER, end: GUTTER }}
      >
        <LazyRow.Items
          data={cards}
          keyExtractor={(card) => String(card.id)}
          estimatedItemSize={CARD_WIDTH}
        >
          {({ item }) => <ReadNextCard {...item} />}
        </LazyRow.Items>
      </LazyRow>
    </Column>
  );
}

/** Tapping opens the manga; the tonal button adds it to Planning. */
const ReadNextCard = memo(function ReadNextCard(card: ReadNextCardValues) {
  const router = useRouter();
  const m3 = useThemeM3Colors();
  const [success, warning] = useThemeColor(["success", "warning"] as const);
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: { __typename: "Media", id: card.id },
  });
  const title = data.title?.userPreferred ?? "";
  const cover = data.coverImage?.medium;
  const scoreColor =
    card.score == null
      ? undefined
      : { success, warning, destructive: m3.error }[scoreBand(card.score)];

  return (
    <Row
      horizontalArrangement={{ spacedBy: 12 }}
      modifiers={[
        size(CARD_WIDTH, CARD_HEIGHT),
        clip(Shapes.RoundedCorner(24)),
        background(m3.surfaceContainer),
        combinedClickable({
          onClick: () => router.push(mangaHref(mangaKey("anilist", card.id))),
        }),
        semantics({ contentDescription: cardLabel(title, card) }),
        padding(12, 12, 12, 12),
      ]}
    >
      <Box
        modifiers={[
          size(64, 96),
          clip(Shapes.RoundedCorner(14)),
          background(data.coverImage?.color ?? m3.surfaceContainerHighest),
        ]}
      >
        {cover && (
          <Image source={{ uri: cover }} modifiers={[matchParentSize()]} />
        )}
      </Box>
      <Column
        verticalArrangement={{ spacedBy: 2 }}
        modifiers={[weight(1), height(CARD_HEIGHT - 24)]}
      >
        {/* The card's description reads these: TalkBack read them twice. */}
        <Column
          verticalArrangement={{ spacedBy: 2 }}
          modifiers={[clearAndSetSemantics()]}
        >
          <Text
            style={{ typography: "titleSmall" }}
            maxLines={2}
            overflow="ellipsis"
          >
            {title}
          </Text>
          <Text
            style={{ typography: "bodySmall" }}
            color={m3.onSurfaceVariant}
            maxLines={2}
            overflow="ellipsis"
          >
            {card.why}
          </Text>
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 6 }}
          >
            {scoreColor && (
              <Row
                verticalAlignment="center"
                horizontalArrangement={{ spacedBy: 2 }}
              >
                <Icon name={Icons.star} size={14} color={scoreColor} />
                <Text style={{ typography: "labelMedium" }} color={scoreColor}>
                  {`${card.score}%`}
                </Text>
              </Row>
            )}
            {card.members && (
              <Text
                style={{ typography: "bodySmall" }}
                color={m3.onSurfaceVariant}
                maxLines={1}
              >
                {card.members}
              </Text>
            )}
          </Row>
          {card.rank && (
            <Text
              style={{ typography: "bodySmall" }}
              color={m3.onSurfaceVariant}
              maxLines={1}
            >
              {card.rank}
            </Text>
          )}
        </Column>
        <Box modifiers={[weight(1)]} />
        <FilledTonalButton
          onClick={() => void addToPlanning(card.id)}
          modifiers={[
            semantics({ contentDescription: `Add ${title} to Planning` }),
          ]}
        >
          <Text
            style={{ typography: "labelLarge" }}
            modifiers={[clearAndSetSemantics()]}
          >
            Add to Planning
          </Text>
        </FilledTonalButton>
      </Column>
    </Row>
  );
});
