import { HStack, LazyHStack, ScrollView, VStack } from "@expo/ui/swift-ui";
import {
  frame,
  padding,
  scrollClipDisabled,
  scrollIndicators,
} from "@expo/ui/swift-ui/modifiers";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/swift-ui/text";
import type { NewSeason } from "./hooks/use-new-seasons";
import { useNewSeasons } from "./hooks/use-new-seasons";
import type { NewSeasonsSectionProps } from "./new-seasons-section";
import { SeasonItem } from "./season-item";

const CARD = 106;

export function NewSeasonsSection({ title }: NewSeasonsSectionProps) {
  const seasons = useNewSeasons();
  if (!seasons.length) return null;

  return (
    <VStack alignment="leading" spacing={8}>
      <HStack modifiers={[padding({ horizontal: GUTTER })]}>
        <Text textStyle="title3" weight="bold">
          {title}
        </Text>
      </HStack>
      <ScrollView
        axes="horizontal"
        modifiers={[scrollIndicators("hidden"), scrollClipDisabled()]}
      >
        <LazyHStack
          alignment="top"
          spacing={10}
          modifiers={[
            padding({ horizontal: GUTTER }),
            // A recycled row has no height until a card is measured.
            frame({ minHeight: CARD * 1.5 }),
          ]}
        >
          <LazyHStack.ForEach
            data={seasons}
            keyExtractor={(item) => String(item.id)}
            estimatedItemSize={CARD}
          >
            {({ item: { after, ...item } }: { item: NewSeason }) => (
              <SeasonItem
                {...item}
                afterId={after.id}
                afterTitle={after.title}
                width={CARD}
              />
            )}
          </LazyHStack.ForEach>
        </LazyHStack>
      </ScrollView>
    </VStack>
  );
}
