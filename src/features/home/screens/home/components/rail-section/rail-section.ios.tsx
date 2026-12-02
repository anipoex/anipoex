import {
  Button,
  HStack,
  LazyHStack,
  ScrollView,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  buttonStyle,
  frame,
  padding,
  scrollClipDisabled,
  scrollIndicators,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { GUTTER } from "@/components/native/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { GridItem } from "@/features/manga/components/manga-grid/grid-item";
import { toRouteParams } from "@/features/manga/utils/search-params";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import type { RailSectionProps } from "./rail-section";

const CARD = 106;

export function RailSection({
  title,
  media,
  params,
  community,
}: RailSectionProps) {
  const router = useRouter();
  const seeAllFont = useFont("body");

  return (
    <VStack alignment="leading" spacing={8}>
      <HStack modifiers={[padding({ horizontal: GUTTER })]}>
        <Text textStyle="title3" weight="bold">
          {title}
        </Text>
        <Spacer />
        {params && (
          <Button
            label="See All"
            onPress={() =>
              router.push({
                pathname: "/search",
                params: toRouteParams(params),
              })
            }
            modifiers={[buttonStyle("borderless"), seeAllFont]}
          />
        )}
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
            data={media}
            keyExtractor={(item) => String(item.id)}
            estimatedItemSize={CARD}
          >
            {({ item }: { item: MangaEntry }) => (
              <GridItem item={item} width={CARD} community={community} />
            )}
          </LazyHStack.ForEach>
        </LazyHStack>
      </ScrollView>
    </VStack>
  );
}
