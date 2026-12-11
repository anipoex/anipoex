import { useFragment } from "@apollo/client/react";
import {
  HStack,
  LazyHStack,
  ScrollView,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  background,
  clipShape,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  onTapGesture,
  padding,
  scrollClipDisabled,
  scrollIndicators,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import { Progress } from "@/components/ui/progress";
import type { ContinueItem } from "@/features/home/utils/continue-items";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { ContinueSectionProps } from "./continue-section";
import { useContinueActions } from "./hooks/use-continue-actions";

const CARD_WIDTH = 240;
// The cover and the card's padding.
const CARD_HEIGHT = 90;

// Values, not the item: the list's items are rebuilt whenever one changes.
const renderCard = ({ item }: { item: ContinueItem }) => (
  <ContinueCard
    mangaId={item.mangaId}
    unread={item.unread}
    chapterId={item.next?.id}
    chapterNumber={item.next?.number}
  />
);

export function ContinueSection({ title, items }: ContinueSectionProps) {
  return (
    <VStack alignment="leading" spacing={8}>
      <Text
        textStyle="title3"
        weight="bold"
        modifiers={[padding({ horizontal: GUTTER })]}
      >
        {title}
      </Text>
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
            data={items}
            keyExtractor={(item) => String(item.mangaId)}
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
 * Opens the reader at the next chapter, or the manga without one; its context
 * menu also opens the manga. Title and progress from the cache.
 */
const ContinueCard = memo(function ContinueCard({
  mangaId,
  unread,
  chapterId,
  chapterNumber,
}: {
  mangaId: number;
  unread: number;
  chapterId?: string;
  chapterNumber?: number;
}) {
  const { open, icon, menu } = useContinueActions(
    mangaId,
    chapterId,
    chapterNumber,
  );
  const overlay = useThemeColor("overlay");
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: { __typename: "Media", id: mangaId },
  });
  const title = data.title?.userPreferred ?? "";
  const cover = data.coverImage?.medium;
  const read = data.mediaListEntry?.progress ?? 0;
  const label =
    chapterId === undefined
      ? `${title}, ${unread} new, open details`
      : `Continue ${title}, Ch. ${chapterNumber} · ${unread} new`;

  return (
    <ContextMenu items={menu}>
      <HStack
        spacing={10}
        modifiers={[
          padding({ all: 10 }),
          frame({ width: CARD_WIDTH, alignment: "leading" }),
          glassEffect({
            glass: { variant: "regular", interactive: true },
            shape: "roundedRectangle",
            cornerRadius: 18,
          }),
          onTapGesture(open),
          accessibilityElement("ignore"),
          accessibilityLabel(label),
          accessibilityAddTraits(["isButton"]),
        ]}
      >
        <ZStack
          modifiers={[
            frame({ width: 48, height: 70 }),
            background(data.coverImage?.color ?? overlay),
            clipShape("roundedRectangle", 8),
          ]}
        >
          {cover && <Image source={{ uri: cover }} />}
          <HStack
            modifiers={[
              frame({ width: 24, height: 24 }),
              background("#0000008c", shapes.circle()),
              // A mark: the card's label already says what a tap does.
              accessibilityHidden(),
            ]}
          >
            <Icon
              name={icon}
              size={11}
              modifiers={[foregroundStyle("#ffffff")]}
            />
          </HStack>
        </ZStack>
        <VStack alignment="leading" spacing={4}>
          <Text
            textStyle="subheadline"
            weight="semibold"
            modifiers={[lineLimit(1)]}
          >
            {title}
          </Text>
          <HStack spacing={6}>
            <Text
              textStyle="caption"
              modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
            >
              Read
            </Text>
            <Badge>c.{read}</Badge>
            <Badge color="primary">+{unread}</Badge>
          </HStack>
          <Progress value={(read / (read + unread)) * 100} size="sm" />
        </VStack>
      </HStack>
    </ContextMenu>
  );
});
