import { useFragment } from "@apollo/client/react";
import {
  Button,
  HStack,
  LazyHStack,
  ScrollView,
  Spacer,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  controlSize,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  onTapGesture,
  padding,
  scrollClipDisabled,
  scrollIndicators,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import { Image } from "@/components/native/swift-ui/image";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Icon, Icons, sfSymbol } from "@/components/ui/icon";
import { cardLabel } from "@/features/home/utils/read-next-card";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { scoreBand } from "@/features/manga/utils/community-stats";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { toRouteParams } from "@/features/manga/utils/search-params";
import { useThemeColor } from "@/hooks/use-theme-color";
import { SectionPlaceholder } from "../section-placeholder";
import { TOP_RATED_NOTE } from "./constants";
import {
  type ReadNextCardValues,
  useReadNextCards,
} from "./hooks/use-read-next-cards";
import type { ReadNextSectionProps } from "./read-next-section";

const CARD_WIDTH = 280;
// Two title lines, four of details and the button, beside a 64×96 cover.
const CARD_HEIGHT = 168;

const renderCard = ({ item }: { item: ReadNextCardValues }) => (
  <ReadNextCard {...item} />
);

export function ReadNextSection({ title }: ReadNextSectionProps) {
  const router = useRouter();
  const seeAllFont = useFont("body");
  const { cards, loading, seeAll, hint } = useReadNextCards();
  if (loading) return <SectionPlaceholder id="because" />;
  if (!cards.length) return null;

  return (
    <VStack alignment="leading" spacing={8}>
      <HStack modifiers={[padding({ horizontal: GUTTER })]}>
        <Text textStyle="title3" weight="bold">
          {title}
        </Text>
        <Spacer />
        <Button
          label="See All"
          onPress={() =>
            router.push({
              pathname: "/search",
              params: toRouteParams(seeAll),
            })
          }
          modifiers={[buttonStyle("borderless"), seeAllFont]}
        />
      </HStack>
      {hint && (
        <Text
          textStyle="footnote"
          modifiers={[
            foregroundStyle("secondary"),
            padding({ horizontal: GUTTER }),
          ]}
        >
          {TOP_RATED_NOTE}
        </Text>
      )}
      <ScrollView
        axes="horizontal"
        modifiers={[scrollIndicators("hidden"), scrollClipDisabled()]}
      >
        <LazyHStack
          spacing={10}
          modifiers={[
            padding({ horizontal: GUTTER }),
            // A recycled row has no height until a card is measured.
            frame({ height: CARD_HEIGHT }),
          ]}
        >
          <LazyHStack.ForEach
            data={cards}
            keyExtractor={(card) => String(card.id)}
            estimatedItemSize={CARD_WIDTH}
          >
            {renderCard}
          </LazyHStack.ForEach>
        </LazyHStack>
      </ScrollView>
    </VStack>
  );
}

/**
 * Tapping opens the manga; the button adds it. The details are one element
 * to VoiceOver, so the button stays its own.
 */
const ReadNextCard = memo(function ReadNextCard(card: ReadNextCardValues) {
  const router = useRouter();
  const overlay = useThemeColor("overlay");
  const [success, warning, destructive] = useThemeColor([
    "success",
    "warning",
    "destructive",
  ] as const);
  const buttonFont = useFont("footnote", "semibold");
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
      : { success, warning, destructive }[scoreBand(card.score)];

  return (
    <HStack
      alignment="top"
      spacing={10}
      modifiers={[
        padding({ all: 10 }),
        frame({
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          alignment: "topLeading",
        }),
        glassEffect({
          glass: { variant: "regular", interactive: true },
          shape: "roundedRectangle",
          cornerRadius: 18,
        }),
        onTapGesture(() =>
          router.push(mangaHref(mangaKey("anilist", card.id))),
        ),
      ]}
    >
      <ZStack
        modifiers={[
          frame({ width: 64, height: 96 }),
          background(data.coverImage?.color ?? overlay),
          clipShape("roundedRectangle", 8),
          accessibilityHidden(),
        ]}
      >
        {cover && <Image source={{ uri: cover }} />}
      </ZStack>
      <VStack alignment="leading" spacing={4}>
        <VStack
          alignment="leading"
          spacing={3}
          modifiers={[
            accessibilityElement("ignore"),
            accessibilityLabel(cardLabel(title, card)),
            accessibilityAddTraits(["isButton"]),
          ]}
        >
          <Text
            textStyle="subheadline"
            weight="semibold"
            modifiers={[lineLimit(2)]}
          >
            {title}
          </Text>
          <Text
            textStyle="caption"
            modifiers={[foregroundStyle("secondary"), lineLimit(2)]}
          >
            {card.why}
          </Text>
          {/* The card's label already says these. */}
          <HStack spacing={6} modifiers={[accessibilityHidden()]}>
            {scoreColor && (
              <HStack spacing={2}>
                <Icon
                  name={Icons.star}
                  size={11}
                  modifiers={[foregroundStyle(scoreColor)]}
                />
                <Text
                  textStyle="caption"
                  weight="semibold"
                  modifiers={[foregroundStyle(scoreColor)]}
                >
                  {`${card.score}%`}
                </Text>
              </HStack>
            )}
            {card.members && (
              <Text
                textStyle="caption"
                modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
              >
                {card.members}
              </Text>
            )}
          </HStack>
          {card.rank && (
            <Text
              textStyle="caption"
              modifiers={[
                foregroundStyle("secondary"),
                lineLimit(1),
                accessibilityHidden(),
              ]}
            >
              {card.rank}
            </Text>
          )}
        </VStack>
        <Spacer />
        <Button
          label="Add to Planning"
          systemImage={sfSymbol(Icons.add)}
          onPress={() => void addToPlanning(card.id)}
          modifiers={[
            buttonStyle("bordered"),
            controlSize("small"),
            buttonFont,
            accessibilityLabel(`Add ${title} to Planning`),
          ]}
        />
      </VStack>
    </HStack>
  );
});
