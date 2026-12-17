import {
  HStack,
  Popover,
  Rectangle,
  ScrollView,
  // biome-ignore lint/style/noRestrictedImports: spans must be @expo/ui's Text
  Text as Span,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  clipShape,
  fixedSize,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  onGeometryChange,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { Text } from "@/components/native/swift-ui/text";
import { Icons } from "@/components/ui/icon";
import { SplitBadge } from "@/components/ui/split-badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { CommunityProps } from "./community";
import { HINT, UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";
import { type CommunitySlice, chunk, statColumns } from "./utils";

const SECONDARY = foregroundStyle("secondary");
// Wraps instead of truncating where a stack offers one line.
const WRAP = fixedSize({ horizontal: false, vertical: true });
type Palette = Record<CommunitySlice["color"], string>;
const GAP = 2;

/** The cover opens a popover bubble of what AniList's readers say. */
export function Community({
  mangaId,
  loading,
  onRetry,
  children,
}: CommunityProps) {
  const [open, setOpen] = useState(false);
  const { stats, distribution, distributionLabel, complete } =
    useCommunity(mangaId);
  const [primary, success, info, warning, destructive] = useThemeColor([
    "primary",
    "success",
    "info",
    "warning",
    "destructive",
  ] as const);
  const palette: Palette = { primary, success, info, warning, destructive };
  const rows = chunk(stats, statColumns(useWindowDimensions().fontScale));
  if (
    mangaId == null ||
    (complete && stats.length === 0 && distribution.length === 0)
  )
    return children({});

  return (
    <Popover isPresented={open} onIsPresentedChange={setOpen} arrowEdge="top">
      <Popover.Trigger>
        {children({ onPress: () => setOpen(true), accessibilityHint: HINT })}
      </Popover.Trigger>
      <Popover.Content>
        {/* Sized to its figures up to the cap, then it scrolls. */}
        <ScrollView
          modifiers={[frame({ width: 320 }), frame({ maxHeight: 480 })]}
        >
          {!complete ? (
            loading ? (
              <LoadingState />
            ) : (
              <EmptyState
                {...UNLOADED}
                actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
              />
            )
          ) : (
            <VStack
              alignment="leading"
              spacing={14}
              modifiers={[
                padding({ all: 16 }),
                frame({ maxWidth: Infinity, alignment: "leading" }),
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
        </ScrollView>
      </Popover.Content>
    </Popover>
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
          {"●\u00A0"}
        </Span>,
        <Span key={slice.status} modifiers={[SECONDARY]}>
          {`${slice.label}\u00A0${slice.percent}${i < slices.length - 1 ? "   " : ""}`}
        </Span>,
      ])}
    </Text>
  );
}
