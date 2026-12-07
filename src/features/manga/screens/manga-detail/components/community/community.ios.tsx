import {
  Button,
  HStack,
  Rectangle,
  Spacer,
  // biome-ignore lint/style/noRestrictedImports: spans must be @expo/ui's Text
  Text as Span,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityHint,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
  onGeometryChange,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { SplitBadge } from "@/components/ui/split-badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import { openExternal } from "@/utils/open-external";
import type { CommunityProps } from "./community";
import { UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";
import { type CommunitySlice, chunk, forumUrl, statColumns } from "./utils";

const SECONDARY = foregroundStyle("secondary");
// Wraps instead of truncating where a stack offers one line.
const WRAP = fixedSize({ horizontal: false, vertical: true });
type Palette = Record<CommunitySlice["color"], string>;
const GAP = 2;

/** The Community tab's cards; reviews and threads open AniList. */
export function Community({ mangaId, loading, onRetry }: CommunityProps) {
  const { stats, distribution, distributionLabel, reviews, complete } =
    useCommunity(mangaId);
  const [card, primary, success, info, warning, destructive] = useThemeColor([
    "surface-secondary",
    "primary",
    "success",
    "info",
    "warning",
    "destructive",
  ] as const);
  const palette: Palette = { primary, success, info, warning, destructive };
  const cardBackground = background(
    card,
    shapes.roundedRectangle({ cornerRadius: 20 }),
  );
  const rows = chunk(stats, statColumns(useWindowDimensions().fontScale));
  if (!complete)
    return loading ? (
      <LoadingState />
    ) : (
      <EmptyState
        {...UNLOADED}
        actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
      />
    );

  return (
    <VStack alignment="leading" spacing={12}>
      {(stats.length > 0 || distribution.length > 0) && (
        <VStack
          alignment="leading"
          spacing={14}
          modifiers={[
            padding({ all: 16 }),
            frame({ maxWidth: Infinity, alignment: "leading" }),
            cardBackground,
          ]}
        >
          {rows.map((row) => (
            <HStack key={row[0]?.label} alignment="top" spacing={12}>
              {row.map((stat) => (
                <VStack
                  key={stat.label}
                  alignment="leading"
                  spacing={4}
                  modifiers={[
                    frame({ maxWidth: Infinity, alignment: "leading" }),
                    accessibilityElement("ignore"),
                    accessibilityLabel(stat.spoken),
                  ]}
                >
                  {stat.badge ? (
                    <SplitBadge
                      segments={[
                        { ...stat.badge, icon: Icons[stat.badge.icon] },
                      ]}
                    />
                  ) : (
                    <Text textStyle="subheadline" weight="semibold">
                      {stat.value}
                    </Text>
                  )}
                  <Text
                    textStyle="subheadline"
                    weight="medium"
                    modifiers={[multilineTextAlignment("leading"), WRAP]}
                  >
                    {stat.label}
                  </Text>
                  <Text
                    textStyle="caption"
                    modifiers={[
                      SECONDARY,
                      multilineTextAlignment("leading"),
                      WRAP,
                    ]}
                  >
                    {stat.note}
                  </Text>
                </VStack>
              ))}
            </HStack>
          ))}
          {distribution.length > 0 && (
            <VStack alignment="leading" spacing={8}>
              <Bar
                slices={distribution}
                label={distributionLabel}
                palette={palette}
              />
              {/* The bar's label says it. */}
              <Legend slices={distribution} palette={palette} />
            </VStack>
          )}
        </VStack>
      )}

      <Text
        textStyle="headline"
        modifiers={[accessibilityAddTraits(["isHeader"])]}
      >
        Reviews
      </Text>
      {reviews.length ? (
        reviews.map((review) => (
          <Button
            key={review.id}
            onPress={() => openExternal(review.url)}
            modifiers={[
              buttonStyle("plain"),
              accessibilityLabel(review.spoken),
              accessibilityHint("Opens on AniList"),
            ]}
          >
            <VStack
              alignment="leading"
              spacing={6}
              modifiers={[
                padding({ all: 16 }),
                frame({ maxWidth: Infinity, alignment: "leading" }),
                cardBackground,
              ]}
            >
              <Text
                textStyle="subheadline"
                weight="semibold"
                modifiers={[multilineTextAlignment("leading"), WRAP]}
              >
                {`${review.author} · ${review.score}/100 · ${review.votes} helpful`}
              </Text>
              <Text
                textStyle="subheadline"
                modifiers={[
                  SECONDARY,
                  multilineTextAlignment("leading"),
                  lineLimit(4),
                  WRAP,
                ]}
              >
                {review.summary}
              </Text>
              <HStack spacing={4}>
                <Text
                  textStyle="footnote"
                  modifiers={[foregroundStyle(primary)]}
                >
                  Read on AniList
                </Text>
                <Icon name={Icons.openExternal} size={12} color={primary} />
              </HStack>
            </VStack>
          </Button>
        ))
      ) : (
        <Text textStyle="subheadline" modifiers={[SECONDARY]}>
          No reviews yet
        </Text>
      )}

      <Button
        onPress={() => openExternal(forumUrl(mangaId))}
        modifiers={[buttonStyle("plain"), accessibilityHint("Opens the forum")]}
      >
        <HStack
          spacing={8}
          modifiers={[
            padding({ all: 16 }),
            frame({ maxWidth: Infinity }),
            cardBackground,
          ]}
        >
          <Text>Discussions on AniList</Text>
          <Spacer />
          <Icon name={Icons.openExternal} size={14} muted />
        </HStack>
      </Button>
    </VStack>
  );
}

/** Each status's share of the readers, as one spoken element. */
function Bar({
  slices,
  label,
  palette,
}: {
  slices: CommunitySlice[];
  label: string;
  palette: Palette;
}) {
  const [width, setWidth] = useState(0);
  const room = width - GAP * (slices.length - 1);

  return (
    <HStack
      spacing={GAP}
      modifiers={[
        frame({
          maxWidth: Infinity,
          minHeight: 8,
          maxHeight: 8,
          alignment: "leading",
        }),
        onGeometryChange((size) => setWidth(size.width)),
        clipShape("capsule"),
        accessibilityElement("ignore"),
        accessibilityLabel(`Readers: ${label}`),
      ]}
    >
      {width > 0 &&
        slices.map((slice) => (
          <Rectangle
            key={slice.status}
            modifiers={[
              frame({ width: (room * slice.share) / 100, height: 8 }),
              foregroundStyle(palette[slice.color]),
            ]}
          />
        ))}
    </HStack>
  );
}

/** One wrapping line of colored dots and percentages; spans take its font. */
function Legend({
  slices,
  palette,
}: {
  slices: CommunitySlice[];
  palette: Palette;
}) {
  return (
    <Text textStyle="caption" modifiers={[accessibilityHidden(true)]}>
      {slices.flatMap((slice, i) => [
        <Span
          key={`${slice.status}-dot`}
          modifiers={[foregroundStyle(palette[slice.color])]}
        >
          {"● "}
        </Span>,
        <Span key={slice.status} modifiers={[SECONDARY]}>
          {`${slice.label} ${slice.percent}${i < slices.length - 1 ? "   " : ""}`}
        </Span>,
      ])}
    </Text>
  );
}
