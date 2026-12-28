import { Box, Column } from "@expo/ui/jetpack-compose";
import {
  align,
  background,
  clickable,
  clip,
  combinedClickable,
  fillMaxSize,
  fillMaxWidth,
  height as heightModifier,
  matchParentSize,
  padding,
  Shapes,
  semantics,
  testID as testIDModifier,
  width as widthModifier,
} from "@expo/ui/jetpack-compose/modifiers";
import { StyleSheet, useWindowDimensions } from "react-native";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { linearGradient } from "@/components/native/jetpack-compose/linear-gradient";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { useColors } from "@/components/ui/badge/badge.android";
import { Host, useIsInsideHost } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Progress } from "@/components/ui/progress";
import { SplitBadge } from "@/components/ui/split-badge";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { ramp } from "@/utils/ramp";
import { COVER_RADIUS } from "./constants";
import { CoverImage } from "./cover-image";
import type { MangaCardProps } from "./manga-card";
import {
  badgeWidth,
  fitRank,
  fitsBeside,
  ICON_BADGE,
  LOADER_BADGE,
} from "./utils/badge-fit";
import { cornerBadge, countSegments } from "./utils/badges";

/** Legible on any cover: a light caption over the dark wash. */
const SHADOW = { color: "#000000b3", offsetX: 0, offsetY: 1, blurRadius: 3 };
const SCRIM = ramp("#000000");
/** `SplitBadge`'s sizes, for what fits along the top. */
const BADGE = { padding: 4, icon: 11, gap: 2, font: 11, inset: 8 };

/**
 * Compose card, meant to sit inside a Host. Standalone it brings its own,
 * too heavy to repeat in an RN list.
 */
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
  radius = COVER_RADIUS.android,
  accessibilityLabel,
  accessibilityHint,
  testID,
  onPress,
  onLongPress,
}: MangaCardProps) {
  const isInsideHost = useIsInsideHost();
  const corner = cornerBadge(status, mark);
  const counts = countSegments(downloads, unread, ahead);
  const pill = score ? [{ ...score, icon: Icons.star }] : counts;
  const m3 = useThemeM3Colors();
  const { content: ink } = useColors(pill.at(-1)?.color ?? "secondary");
  const flat = StyleSheet.flatten(style) ?? {};
  const width = typeof flat.width === "number" ? flat.width : undefined;
  const { fontScale } = useWindowDimensions();
  const loading = scanning && !score;
  // The pill's ring adds 1 on each side.
  const right = loading
    ? LOADER_BADGE
    : pill.length && badgeWidth(pill, BADGE, fontScale) + 2;
  const fits = (left: number) => fitsBeside(width, left, right, BADGE.inset);
  const shownRank = selecting
    ? undefined
    : fitRank(rank, fits, BADGE, fontScale);
  const showCorner =
    !shownRank && !score && !!corner && !selecting && fits(ICON_BADGE);
  const caption = labelIcon ? (
    <SplitBadge
      segments={[{ color: "secondary", icon: labelIcon, label: label ?? "" }]}
    />
  ) : (
    <Badge>{label}</Badge>
  );

  // `combinedClickable` always reports a long-click action to TalkBack.
  const click = (indication: boolean) =>
    onLongPress
      ? [
          combinedClickable(
            { onClick: onPress, onLongClick: onLongPress },
            { indication },
          ),
        ]
      : onPress
        ? [clickable(onPress, { indication })]
        : [];
  // The name TalkBack reads, over the whole card: cover and title.
  const named = [
    ...(accessibilityLabel
      ? [
          semantics({
            contentDescription: accessibilityHint
              ? `${accessibilityLabel}, ${accessibilityHint}`
              : accessibilityLabel,
          }),
        ]
      : []),
    ...(testID ? [testIDModifier(testID)] : []),
  ];
  const press = [...named, ...click(true)];
  // In select mode the mark is the card's one TalkBack stop, as on iOS.
  const hidden = selectOverlay ? [clearAndSetSemantics()] : [];

  const content = (
    <Box
      contentAlignment="center"
      modifiers={[
        fillMaxSize(),
        clip(Shapes.RoundedCorner(radius)),
        ...(titlePosition === "over" ? hidden : []),
      ]}
    >
      <Box contentAlignment="center" modifiers={[matchParentSize()]}>
        {cover ? (
          <CoverImage
            cover={cover}
            coverThumb={coverThumb}
            coverColor={coverColor}
          />
        ) : (
          <Icon name={Icons.cover} size={22} muted />
        )}
      </Box>
      {(shownRank || showCorner) && (
        <Box modifiers={[align("topStart"), padding(8, 8, 8, 8)]}>
          {shownRank ? (
            <SplitBadge segments={[{ color: "secondary", ...shownRank }]} />
          ) : (
            corner && (
              <Badge
                color={corner.color}
                icon={corner.icon}
                image={corner.logo}
              />
            )
          )}
        </Box>
      )}
      {(loading || pill.length > 0) && (
        <Box modifiers={[align("topEnd"), padding(8, 8, 8, 8)]}>
          {loading ? (
            <Loader size="sm" />
          ) : (
            // A 1dp ring in the text's color, so the pill holds on any cover.
            <Box
              modifiers={[
                clip(Shapes.Circle),
                ...(ink ? [background(ink)] : []),
                padding(1, 1, 1, 1),
              ]}
            >
              <SplitBadge segments={pill} />
            </Box>
          )}
        </Box>
      )}
      {titlePosition === "split" && label && (
        <Box modifiers={[align("bottomCenter"), padding(8, 8, 8, 8)]}>
          {caption}
        </Box>
      )}
      {titlePosition === "over" && (title || label) && (
        <Box modifiers={[matchParentSize()]} contentAlignment="bottomCenter">
          <Box modifiers={[fillMaxWidth()]}>
            {/* `matchParentSize` keeps the ramp out of the box's measurement,
                so the text is what sets the height. */}
            <Column modifiers={[matchParentSize(), linearGradient(SCRIM)]} />
            <Column
              horizontalAlignment="center"
              verticalArrangement={{ spacedBy: 4 }}
              modifiers={[fillMaxWidth(), padding(8, 48, 8, 8)]}
            >
              {label && caption}
              {/* Compose gives an empty Text a line's height: the detail's
                  cover, label only, sat a line high. */}
              {title && (
                <Text
                  style={{
                    typography: "bodyMedium",
                    textAlign: "center",
                    shadow: SHADOW,
                  }}
                  color="#ffffff"
                  maxLines={2}
                  overflow="ellipsis"
                  modifiers={[fillMaxWidth()]}
                >
                  {title}
                </Text>
              )}
            </Column>
          </Box>
        </Box>
      )}
      {titlePosition === "over" && (
        <Box modifiers={[matchParentSize(), ...press]} />
      )}
    </Box>
  );

  const height =
    typeof flat.height === "number"
      ? flat.height
      : width
        ? width * (3 / 2)
        : undefined;
  const sized = [
    ...(width ? [widthModifier(width)] : []),
    ...(height ? [heightModifier(height)] : []),
  ];

  // Needs a width in `style`: Compose has no `aspectRatio` to size the cover.
  const body =
    titlePosition !== "over" ? (
      <Box
        modifiers={[
          ...(width ? [widthModifier(width)] : []),
          ...(selectOverlay ? [] : [...named, ...click(false)]),
          // Last, so it keeps the label and click: the badges and title would
          // follow the label.
          ...(accessibilityLabel && !selectOverlay
            ? [clearAndSetSemantics()]
            : []),
        ]}
      >
        <Column verticalArrangement={{ spacedBy: 6 }} modifiers={hidden}>
          <Column modifiers={sized}>{content}</Column>
          <Text
            style={{ typography: "bodyMedium", fontWeight: "600" }}
            maxLines={2}
            minLines={2}
            overflow="ellipsis"
            modifiers={[fillMaxWidth()]}
          >
            {title}
          </Text>
          {subtitle && titlePosition === "below" && (
            <Text
              style={{ typography: "bodySmall" }}
              color={m3.onSurfaceVariant}
              maxLines={2}
              minLines={2}
              overflow="ellipsis"
              modifiers={[fillMaxWidth()]}
            >
              {subtitle}
            </Text>
          )}
          {label && titlePosition === "below" && caption}
          {progress != null && <Progress value={progress * 100} size="sm" />}
        </Column>
        {selectOverlay && <Box modifiers={sized}>{selectOverlay}</Box>}
        {/* Takes touch and draws the rounded ripple, so the bar isn't clipped;
            TalkBack uses the card's own click. */}
        {(onPress || onLongPress) && (
          <Box
            modifiers={[
              matchParentSize(),
              clearAndSetSemantics(),
              clip(Shapes.RoundedCorner(radius)),
              ...click(true),
            ]}
          />
        )}
      </Box>
    ) : (
      <Box modifiers={sized}>
        {content}
        {selectOverlay}
      </Box>
    );

  if (isInsideHost) return body;

  return (
    <Host style={style} matchContents={{ vertical: true }}>
      {body}
    </Host>
  );
}
