import {
  Button,
  HStack,
  Rectangle,
  Spacer,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityIdentifier,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  fixedSize,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  multilineTextAlignment,
  onLongPressGesture,
  onTapGesture,
  padding,
  shadow,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { SEMANTIC_COLOR } from "@/components/ui/colors";
import { Host, useIsInsideHost } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Progress } from "@/components/ui/progress";
import { SplitBadge } from "@/components/ui/split-badge";
import { useThemeColor } from "@/hooks/use-theme-color";
import { ramp } from "@/utils/ramp";
import { COVER_RADIUS } from "./constants";
import type { MangaCardProps } from "./manga-card";
import {
  badgeWidth,
  fitsBeside,
  ICON_BADGE,
  LOADER_BADGE,
} from "./utils/badge-fit";
import { cornerBadge, countSegments } from "./utils/badges";

const SCRIM = ramp("#000000");
/** `SplitBadge`'s sizes, for what fits along the top. */
const BADGE = { padding: 6, icon: 10, gap: 2, font: 12, inset: 8 };
/** Legible on any cover: a light caption over the dark wash. */
const OVER_COVER = [
  multilineTextAlignment("center"),
  shadow({ color: "#000000b3", radius: 3, x: 0, y: 1 }),
  frame({ maxWidth: Infinity }),
];

export function MangaCard({
  cover,
  coverThumb,
  coverColor,
  status,
  mark,
  title,
  label,
  subtitle,
  labelIcon,
  rank,
  score,
  titlePosition = "split",
  progress,
  unread,
  ahead,
  downloads = 0,
  scanning = false,
  selecting = false,
  overlay: selectOverlay,
  style,
  radius = COVER_RADIUS.ios,
  accessibilityLabel: a11yLabel,
  testID,
  onPress,
  onLongPress,
}: MangaCardProps) {
  const corner = cornerBadge(status, mark);
  const counts = countSegments(downloads, unread, ahead);
  const [card, overlay, solid, popover, scoreInk] = useThemeColor([
    "card",
    "overlay",
    "surface-secondary",
    "popover",
    SEMANTIC_COLOR[score?.color ?? "secondary"].token.label,
  ]);
  const isInsideHost = useIsInsideHost();
  const { fontScale } = useWindowDimensions();
  // Keeps its headers: an image host can refuse a request without its Referer.
  const coverSource = typeof cover === "string" ? { uri: cover } : cover;

  const flat = StyleSheet.flatten(style) ?? {};
  const width = typeof flat.width === "number" ? flat.width : undefined;
  const height =
    typeof flat.height === "number"
      ? flat.height
      : width
        ? width * (3 / 2)
        : undefined;
  // The score's ring adds 1 on each side.
  const right = score
    ? badgeWidth([{ ...score, icon: Icons.star }], BADGE, fontScale) + 2
    : scanning
      ? LOADER_BADGE
      : badgeWidth(counts, BADGE, fontScale);
  const fits = (left: number) => fitsBeside(width, left, right, BADGE.inset);
  const showRank =
    !!rank && !selecting && fits(badgeWidth([rank], BADGE, fontScale));
  const showCorner =
    !showRank && !score && !!corner && !selecting && fits(ICON_BADGE);
  const caption = labelIcon ? (
    <SplitBadge
      segments={[{ color: "secondary", icon: labelIcon, label: label ?? "" }]}
    />
  ) : (
    <Badge>{label}</Badge>
  );

  const content = (
    <ZStack
      modifiers={[
        // The card's `accessibilityLabel` speaks for it; texts would repeat it.
        ...(a11yLabel ? [accessibilityHidden()] : []),
        glassEffect({
          glass: {
            variant: "regular",
            interactive: !!onPress || !!onLongPress,
            tint: coverColor ?? card,
          },
          shape: "roundedRectangle",
          cornerRadius: radius,
        }),
        ...(onPress ? [onTapGesture(onPress)] : []),
        ...(onLongPress ? [onLongPressGesture(onLongPress)] : []),
      ]}
    >
      {coverSource?.uri ? (
        // The thumb shows through until the cover fades in over it.
        <ZStack
          modifiers={[
            background(coverColor ?? overlay),
            clipShape("roundedRectangle", radius),
          ]}
        >
          {coverThumb && <Image source={{ uri: coverThumb }} />}
          <Image source={coverSource} />
        </ZStack>
      ) : (
        <Icon
          name={Icons.cover}
          size={22}
          modifiers={[
            foregroundStyle({
              type: "hierarchical",
              style: "tertiary",
            }),
          ]}
        />
      )}
      {(showRank || showCorner) && (
        <HStack
          modifiers={[
            padding({ all: 8 }),
            frame({
              maxWidth: Infinity,
              maxHeight: Infinity,
              alignment: "topLeading",
            }),
          ]}
        >
          {showRank ? (
            <HStack modifiers={[background(solid, shapes.capsule())]}>
              <SplitBadge segments={[{ color: "secondary", ...rank }]} />
            </HStack>
          ) : (
            corner && <Badge color={corner.color} icon={corner.icon} />
          )}
        </HStack>
      )}
      {score ? (
        <HStack
          modifiers={[
            padding({ all: 8 }),
            frame({
              maxWidth: Infinity,
              maxHeight: Infinity,
              alignment: "topTrailing",
            }),
          ]}
        >
          {/* A 1pt ring in the text's color, so the pill holds on any cover. */}
          <HStack
            modifiers={[
              padding({ all: 1 }),
              background(scoreInk, shapes.capsule()),
            ]}
          >
            <SplitBadge segments={[{ ...score, icon: Icons.star }]} />
          </HStack>
        </HStack>
      ) : (
        (scanning || counts.length > 0) && (
          <HStack
            modifiers={[
              padding({ all: 8 }),
              frame({
                maxWidth: Infinity,
                maxHeight: Infinity,
                alignment: "topTrailing",
              }),
            ]}
          >
            {scanning ? (
              <ZStack
                modifiers={[
                  frame({ width: LOADER_BADGE, height: LOADER_BADGE }),
                  background(popover),
                  clipShape("circle"),
                ]}
              >
                <Loader size="sm" />
              </ZStack>
            ) : (
              counts.length > 0 && (
                // Secondary is see-through, made for rows: over a cover it
                // needs a solid fill behind.
                <HStack
                  modifiers={
                    unread === 0
                      ? [background(solid, shapes.capsule())]
                      : undefined
                  }
                >
                  <SplitBadge segments={counts} />
                </HStack>
              )
            )}
          </HStack>
        )
      )}
      {titlePosition === "split" && label && (
        <HStack
          modifiers={[
            padding({ all: 8 }),
            frame({
              maxWidth: Infinity,
              maxHeight: Infinity,
              alignment: "bottom",
            }),
          ]}
        >
          <HStack modifiers={[background(solid, shapes.capsule())]}>
            {caption}
          </HStack>
        </HStack>
      )}
      <VStack
        spacing={0}
        modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}
      >
        <Spacer />
        {titlePosition === "over" && (title || label) && (
          // A `Rectangle` takes every point it is offered, so without
          // `fixedSize` the wash would claim the space its content leaves.
          <ZStack
            alignment="bottom"
            modifiers={[
              fixedSize({ horizontal: false, vertical: true }),
              clipShape("roundedRectangle", radius),
            ]}
          >
            <Rectangle
              modifiers={[
                foregroundStyle({
                  type: "linearGradient",
                  colors: SCRIM.colors,
                  startPoint: { x: 0.5, y: 0 },
                  endPoint: { x: 0.5, y: 1 },
                }),
              ]}
            />
            <VStack
              spacing={4}
              modifiers={[
                padding({ top: 48, leading: 8, trailing: 8, bottom: 8 }),
                frame({ maxWidth: Infinity }),
              ]}
            >
              {label && (
                <HStack modifiers={[background(solid, shapes.capsule())]}>
                  {caption}
                </HStack>
              )}
              <Text
                textStyle="subheadline"
                modifiers={[
                  foregroundStyle("#ffffff"),
                  fixedSize({ horizontal: false, vertical: true }),
                  lineLimit(2),
                  ...OVER_COVER,
                ]}
              >
                {title}
              </Text>
            </VStack>
          </ZStack>
        )}
      </VStack>
    </ZStack>
  );

  const a11y = [
    ...(a11yLabel
      ? [accessibilityElement("ignore"), accessibilityLabel(a11yLabel)]
      : []),
    ...(onPress || onLongPress ? [accessibilityAddTraits(["isButton"])] : []),
    ...(testID ? [accessibilityIdentifier(testID)] : []),
  ];

  // Outside a Host the RN wrapper below speaks for the card; in select mode,
  // the overlay does.
  const modifiers = isInsideHost && !selectOverlay ? a11y : undefined;

  const titleText = (
    <Text
      textStyle="subheadline"
      weight="semibold"
      modifiers={[
        fixedSize({ horizontal: false, vertical: true }),
        lineLimit({ min: 2, max: 2 }),
      ]}
    >
      {title}
    </Text>
  );

  // Needs a width in `style`: the cover's height comes from it.
  const body =
    titlePosition !== "over" ? (
      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[...(width ? [frame({ width })] : []), ...(modifiers ?? [])]}
      >
        <ZStack
          modifiers={[
            frame({ width, height }),
            // A faded glow: SwiftUI has no negative spread to tame it.
            shadow({
              radius: 9,
              y: 6,
              color: coverColor ? `${coverColor}66` : "#00000000",
            }),
          ]}
        >
          {content}
          {selectOverlay}
        </ZStack>
        {onPress ? (
          <Button
            modifiers={[
              buttonStyle("plain"),
              ...(onLongPress ? [onLongPressGesture(onLongPress)] : []),
            ]}
            onPress={onPress}
          >
            {titleText}
          </Button>
        ) : (
          titleText
        )}
        {/* At AX sizes a card fits ~4 letters a line: the label says it. */}
        {subtitle && titlePosition === "below" && fontScale < 1.5 && (
          <Text
            textStyle="caption"
            modifiers={[
              foregroundStyle("secondary"),
              fixedSize({ horizontal: false, vertical: true }),
              lineLimit({ min: 2, max: 2 }),
            ]}
          >
            {subtitle}
          </Text>
        )}
        {label && titlePosition === "below" && caption}
        {progress != null && <Progress value={progress * 100} size="sm" />}
      </VStack>
    ) : (
      <ZStack modifiers={[frame({ width, height }), ...(modifiers ?? [])]}>
        {content}
        {selectOverlay}
      </ZStack>
    );

  if (isInsideHost) return body;

  return (
    /* <Link.Trigger>'s native view keeps a stale ref to its direct child and
      stops mounting the card after a Fast Refresh remount; a host component's
      type never changes. */
    /* `accessible` makes this a leaf: it merges the texts into one button and
      hides their labels, so unlike in a Host the name is repeated here. */
    <View
      style={style}
      accessible={!!a11yLabel}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      testID={testID}
    >
      <Host matchContents={{ vertical: true }} ignoreSafeArea="all">
        {body}
      </Host>
    </View>
  );
}
