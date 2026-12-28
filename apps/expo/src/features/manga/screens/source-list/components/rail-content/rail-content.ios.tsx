import {
  Button,
  Divider,
  HStack,
  LazyHStack,
  RoundedRectangle,
  ScrollView,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  Animation,
  accessibilityLabel,
  animation,
  background,
  buttonStyle,
  clipShape,
  foregroundStyle,
  frame,
  glassEffect,
  multilineTextAlignment,
  onAppear,
  opacity,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { useReducedMotion } from "react-native-reanimated";
import { Text } from "@/components/native/swift-ui/text";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { COVER_RADIUS } from "@/features/manga/components/manga-card/constants";
import { useThemeColor } from "@/hooks/use-theme-color";
import { COVER } from "../../constants";
import type { RailProps } from "../rail";
import { RailCard } from "../rail-card";
import { useRail } from "./hooks/use-rail";

const COVER_FRAME = frame(COVER);
// The web Skeleton's pulse.
// shortcut: @expo/ui has no repeatForever; 999 halves last ~12 min.
const PULSE = Animation.easeInOut({ duration: 0.7 }).repeat({
  repeatCount: 999,
  autoreverses: true,
});

/** Pulsing glass covers while page one loads; still under Reduce Motion. */
function Placeholders({ tint }: { tint: string }) {
  const reducedMotion = useReducedMotion();
  const [dim, setDim] = useState(false);
  return (
    <HStack
      spacing={10}
      modifiers={[
        padding({ bottom: 6 }),
        opacity(reducedMotion ? 0.7 : dim ? 0.45 : 1),
        animation(PULSE, dim),
        onAppear(() => setDim(true)),
      ]}
    >
      {[0, 1, 2, 3].map((i) => (
        // An empty card: the same glass, with nothing on it.
        <RoundedRectangle
          key={i}
          cornerRadius={COVER_RADIUS.ios}
          modifiers={[
            COVER_FRAME,
            foregroundStyle("clear"),
            glassEffect({
              glass: { variant: "regular", tint },
              shape: "roundedRectangle",
              cornerRadius: COVER_RADIUS.ios,
            }),
          ]}
        />
      ))}
    </HStack>
  );
}

/** A skeleton while the first page loads, then the cards and a More card. */
export function RailContent({ mangaKey, source, actions }: RailProps) {
  const [muted, foreground, card] = useThemeColor([
    "muted",
    "foreground",
    "card",
  ]);
  const { rail, items, notice, menu, loadMore, retry } = useRail(
    mangaKey,
    source.id,
    actions,
  );
  if (!rail) return null;

  if (rail.status === "loading") return <Placeholders tint={card} />;
  // A failed or empty first page, said beside the current card if there is one.
  const line =
    notice === "error" ? (
      <HStack spacing={8}>
        <Text textStyle="subheadline" modifiers={[foregroundStyle("red")]}>
          Couldn't search
        </Text>
        <Button
          label="Retry"
          onPress={retry}
          modifiers={[buttonStyle("borderless")]}
        />
      </HStack>
    ) : notice === "empty" ? (
      <Text textStyle="subheadline" modifiers={[foregroundStyle("secondary")]}>
        No results
      </Text>
    ) : null;
  if (items.length === 0) return line;

  return (
    <VStack alignment="leading" spacing={8}>
      <ScrollView axes="horizontal" showsIndicators={false}>
        <LazyHStack
          spacing={10}
          alignment="top"
          modifiers={[
            padding({ bottom: 6 }),
            // A recycled row has no height until a card is measured: the
            // cover's holds it open, and the cards' text grows it.
            frame({ minHeight: COVER.height }),
          ]}
        >
          <LazyHStack.ForEach
            data={items}
            keyExtractor={(item) => item.manga.url}
            estimatedItemSize={COVER.width}
          >
            {({ item, index }) => (
              <HStack spacing={10} alignment="top">
                <Menu items={menu(item)}>
                  {/* A menu label takes the tint and centres its text: the
                      card keeps its own look. */}
                  <VStack
                    modifiers={[
                      foregroundStyle(foreground),
                      multilineTextAlignment("leading"),
                    ]}
                  >
                    <RailCard item={item} headers={source.headers} />
                  </VStack>
                </Menu>
                {item.current && index === 0 && items.length > 1 && (
                  <Divider modifiers={[frame({ height: COVER.height })]} />
                )}
              </HStack>
            )}
          </LazyHStack.ForEach>
          {(rail.hasNextPage || rail.loadingMore) && (
            // Loads as it scrolls into view; a tap retries a page that failed.
            <Button
              onPress={loadMore}
              modifiers={[
                buttonStyle("plain"),
                onAppear(loadMore),
                accessibilityLabel("More"),
              ]}
            >
              <ZStack
                modifiers={[
                  COVER_FRAME,
                  background(muted),
                  clipShape("roundedRectangle", COVER_RADIUS.ios),
                ]}
              >
                {rail.loadingMore ? (
                  <Loader size="sm" />
                ) : (
                  <Text textStyle="caption" weight="medium">
                    More
                  </Text>
                )}
              </ZStack>
            </Button>
          )}
        </LazyHStack>
      </ScrollView>
      {line}
    </VStack>
  );
}
