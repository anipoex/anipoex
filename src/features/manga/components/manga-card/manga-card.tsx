import type { ImageSource } from "expo-image";
import { cn } from "panelui-native/utils/cn";
import { TiltCard } from "panelui-web/tilt-card";
import type { CSSProperties, ReactNode } from "react";
import {
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import { tv } from "tailwind-variants";
import { Badge } from "@/components/ui/badge";
import { SEMANTIC_COLOR, type SemanticColor } from "@/components/ui/colors";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { PRESS } from "@/components/ui/press";
import { Progress } from "@/components/ui/progress";
import { ScrimGradient } from "@/components/ui/scrim";
import { SplitBadge } from "@/components/ui/split-badge";
import type { MediaStatus } from "@/graphql/types.generated";
import { CoverImage } from "./cover-image";
import { type CornerMark, cornerBadge, countSegments } from "./utils/badges";

/** The cover's corners as a theme token, also for its placeholders. */
export const COVER_ROUNDED = "rounded-lg";

/** A ring in the text color over the segments' fill, which hides an inset one. */
const RING =
  "relative after:pointer-events-none after:absolute after:inset-0 after:rounded-full after:inset-ring after:inset-ring-current";

/** `split` is `below` with the progress caption over the cover's foot. */
export type TitlePosition = "below" | "split" | "over";

export interface MangaCardProps {
  cover?: string | ImageSource | null;
  /** Low-res cover, blown up as a soft preview until `cover` decodes. */
  coverThumb?: string | null;
  coverColor?: string | null;
  status?: MediaStatus | null;
  /** A corner badge in place of the status, e.g. a source's current match. */
  mark?: CornerMark;
  title?: string | null;
  label?: string | null;
  /**
   * Muted text under `title` (`below`), two lines tall so a row stays even.
   * iOS drops it at accessibility text sizes: say it in `accessibilityLabel`.
   */
  subtitle?: string;
  /**
   * `over` keeps `title` and `label` on a scrim over the cover; `split` puts
   * only `label` on it, at its foot.
   * @default "split"
   */
  titlePosition?: TitlePosition;
  /** A glyph before `label`, as the members count shows. */
  labelIcon?: IconName;
  /** The best rank ("#12") and its ranking's icon, top-left in place of the status. */
  rank?: { label: string; icon: IconName };
  /**
   * A score pill top-right in place of the counts, ringed in its text color.
   * The rank leaves first when both don't fit along the top.
   */
  score?: { color: SemanticColor; label: string };
  /** Share read (0–1), a bar under the label; omit if the total is unknown. */
  progress?: number;
  /** Chapters left, a top-right pill ringed like `score`: green, neutral at 0. */
  unread?: number;
  /** Another source has new chapters: a dot in the 0 badge. */
  ahead?: boolean;
  /** Chapters on the device, joined before `unread` in its badge. */
  downloads?: number;
  /** Its sources are being scanned: a loader in the unread badge's place. */
  scanning?: boolean;
  /** In select mode: the corner badge gives way to `overlay`, the press toggles. */
  selecting?: boolean;
  /** Drawn over the cover, above the badges: select mode's mark. */
  overlay?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** The cover's corner radius; the platform's cover radius when omitted. */
  radius?: number;
  className?: string;
  /** Spoken name: `title` is a node, so it can't be read off it. */
  accessibilityLabel?: string;
  /**
   * What a press does, said after the name; TalkBack has no hint, so Android
   * adds it to the name.
   * @platform ios android
   */
  accessibilityHint?: string;
  testID?: string;
  onPress?: () => void;
  onLongPress?: () => void;
  /**
   * Leans the cover towards the pointer, badges and title lifted off it.
   * @platform web
   */
  tilt?: boolean;
}

const cardStyles = tv({
  slots: {
    // The light under the pointer takes the cover's color.
    card: "w-full rounded-[inherit] border-0 p-0 transition-shadow [--pu-color:var(--glare)]",
    image: "",
    badges: "pointer-events-none absolute",
    text: "flex flex-col",
    // Long words break: line-clamp clips an overflow with no ellipsis.
    title: "relative line-clamp-2 text-sm wrap-break-word hyphens-auto",
    label: "relative text-xs",
  },
  variants: {
    position: {
      below: {
        // Only the cover tilts: the text sits under it, outside the card.
        card: cn(
          "relative overflow-visible bg-transparent",
          "shadow-(color:--glare) shadow-none",
          // Flat like `over`: in 3D the layers' depth paints over the light.
          "transform-flat",
        ),
        image: cn(
          "bg-card relative aspect-2/3 w-full overflow-hidden rounded-[inherit]",
          "shadow-(color:--glare) shadow-md transition-shadow group-hover:shadow-sm",
        ),
        // The card doesn't clip, so they can move freely.
        badges: "inset-0",
        // A <button> centers its text by default.
        text: "gap-2 text-start",
        // Always two lines tall, so captions and bars line up across a row.
        title: "order-first min-h-10 leading-5",
        label:
          "bg-secondary text-secondary-foreground max-w-full self-start truncate rounded-full px-1.5 py-0.5 font-medium",
      },
      over: {
        card: "bg-card relative aspect-2/3 overflow-hidden shadow-(color:--glare) shadow-md",
        image: "absolute",
        badges: "inset-0",
        text: "absolute items-center gap-1 pt-12",
        title: "text-center text-white text-shadow-md/70",
      },
    },
    tilt: { true: {}, false: {} },
  },
  compoundVariants: [
    // On tilt, room for their depth
    {
      position: "over",
      tilt: true,
      class: { image: "-inset-1", text: "-inset-x-3 -bottom-3 p-5" },
    },
    {
      position: "over",
      tilt: false,
      class: { image: "inset-0", text: "inset-x-0 bottom-0 p-2" },
    },
  ],
});

/** Moves by its depth as the card leans; a plain box without `tilt`. */
function Layer({
  tilt,
  depth,
  className,
  children,
}: {
  tilt: boolean;
  depth: number;
  className: string;
  children: ReactNode;
}) {
  return tilt ? (
    <TiltCard.Layer depth={depth} className={className}>
      {children}
    </TiltCard.Layer>
  ) : (
    <View className={className}>{children}</View>
  );
}

/** The web card; iOS and Android draw theirs inside the native grid's Host. */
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
  overlay,
  style,
  radius,
  className,
  accessibilityLabel,
  accessibilityHint: _hint,
  testID,
  onPress,
  onLongPress,
  tilt = false,
  // On web, a menu trigger's ref, aria and key handlers, for the pressable.
  ...trigger
}: MangaCardProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const below = titlePosition !== "over";
  const split = titlePosition === "split" && !!label;
  const css = cardStyles({ position: below ? "below" : "over", tilt });
  const corner = cornerBadge(status, mark);
  const counts = countSegments(downloads, unread, ahead);
  const pill = score ? [{ ...score, icon: Icons.star }] : counts;
  const loading = scanning && !score;
  const pressable = !!(onPress || onLongPress);
  const flatStyle = {
    "--glare": `color-mix(in oklab, ${coverColor ?? "var(--color-primary)"} 36%, transparent)`,
    ...flat,
  } as CSSProperties;
  const cardClassName = css.card({ className });
  const caption = (
    <>
      {labelIcon && <Icon name={labelIcon} size={12} inline />}
      {label}
    </>
  );

  const coverLayers = (
    <>
      <Layer tilt={tilt} depth={3} className={css.image()}>
        {cover ? (
          <CoverImage
            style={StyleSheet.absoluteFill}
            cover={cover}
            coverThumb={coverThumb}
            coverColor={coverColor}
          />
        ) : (
          <View
            style={StyleSheet.absoluteFill}
            className="items-center justify-center"
          >
            <Icon
              name={Icons.cover}
              size={22}
              className="text-muted-foreground/20"
            />
          </View>
        )}
      </Layer>
      <Layer tilt={tilt} depth={10} className={css.badges()}>
        {/* A left badge with no room beside the pill wraps to a second
            line, clipped away. */}
        <View
          className={cn(
            "absolute inset-x-2 top-2 flex-row-reverse flex-wrap justify-between gap-x-1 overflow-hidden",
            loading ? "h-6" : "h-5",
          )}
        >
          {loading ? (
            <View className="bg-popover size-6 items-center justify-center rounded-full">
              <Loader size="sm" />
            </View>
          ) : (
            pill.length > 0 && (
              <SplitBadge
                segments={pill}
                solid
                className={cn(
                  RING,
                  SEMANTIC_COLOR[pill.at(-1)?.color ?? "secondary"].className
                    .label,
                  // Secondary is see-through (made for rows); a cover needs it solid.
                  !score && unread === 0 && "bg-surface-secondary",
                )}
              />
            )
          )}
          {!selecting &&
            (score
              ? rank && (
                  // Inline, right to left, so the icon wraps away. Not padded:
                  // Chrome's min-content skips cloned padding (a clipped pill).
                  <View className="block! h-5 min-w-min! grow basis-0 text-left leading-5 [direction:rtl]">
                    <Badge
                      color="secondary"
                      solid
                      className="bg-surface-secondary inline box-decoration-clone px-0 align-top"
                    >
                      <span className="px-1.5">{rank.label}</span>
                      <wbr />
                      <bdi className="-mr-1 pl-1.5">
                        <Icon
                          name={rank.icon}
                          size={12}
                          inline
                          className="relative top-0.5"
                        />
                      </bdi>
                    </Badge>
                  </View>
                )
              : corner && (
                  <Badge
                    color={corner.color}
                    icon={corner.icon}
                    image={corner.logo}
                    className="me-auto"
                  />
                ))}
        </View>
        {split && (
          <View className="absolute inset-x-0 bottom-2 items-center">
            <Badge
              color="secondary"
              solid
              className="bg-surface-secondary gap-0.5"
            >
              {caption}
            </Badge>
          </View>
        )}
      </Layer>
    </>
  );
  // Last, so a title drawn over the cover doesn't take its clicks.
  const overlayLayer = overlay && (
    <Layer
      tilt={tilt}
      depth={10}
      className="absolute inset-0 rounded-[inherit]"
    >
      {overlay}
    </Layer>
  );

  const text = (below || title || label) && (
    <Layer tilt={tilt && !below} depth={6} className={css.text()}>
      {!below && (
        <ScrimGradient
          colorClassName="accent-black"
          style={StyleSheet.absoluteFill}
        />
      )}
      {label &&
        !split &&
        (below ? (
          <TiltCard.Description className={css.label()}>
            {caption}
          </TiltCard.Description>
        ) : (
          <Badge
            color="secondary"
            solid
            className="bg-surface-secondary gap-0.5"
          >
            {caption}
          </Badge>
        ))}
      {/* Not a heading: a button's content can't hold one. */}
      <TiltCard.Title as="p" className={css.title()}>
        {title}
      </TiltCard.Title>
      {below && subtitle && (
        <TiltCard.Description className="text-muted-foreground line-clamp-2 min-h-8 text-xs leading-4">
          {subtitle}
        </TiltCard.Description>
      )}
      {below && progress != null && (
        <Progress value={progress * 100} size="sm" />
      )}
    </Layer>
  );

  // Below, a column outside the card holds its size and colors.
  const box = tilt ? (
    <TiltCard
      className="rounded-[inherit]"
      cardClassName={cardClassName}
      color="primary"
      style={below ? undefined : flatStyle}
    >
      {coverLayers}
      {!below && text}
      {overlayLayer}
    </TiltCard>
  ) : (
    <View
      className={cn("rounded-[inherit]", cardClassName)}
      style={below ? undefined : (flatStyle as ViewStyle)}
    >
      {coverLayers}
      {!below && text}
      {overlayLayer}
    </View>
  );
  const card = below ? (
    <View className="gap-2 rounded-[inherit]" style={flatStyle as ViewStyle}>
      {box}
      {text}
    </View>
  ) : (
    box
  );
  // The card inherits it, so the focus ring follows its corners.
  const corners = radius == null ? undefined : { borderRadius: radius };
  const rounded = radius == null && (below ? COVER_ROUNDED : "rounded-2xl");

  // On web a disabled Pressable is pointer-events: none, killing the tilt.
  if (!pressable) {
    return (
      <View
        role={accessibilityLabel ? "img" : undefined}
        aria-label={accessibilityLabel}
        testID={testID}
        style={corners}
        data-title={titlePosition}
        className={cn("group", rounded)}
      >
        {card}
      </View>
    );
  }

  return (
    <Pressable
      {...trigger}
      onPress={onPress}
      onLongPress={onLongPress}
      // Selecting, the overlay's checkbox is the control: a button can't hold it.
      accessibilityRole={selecting ? "none" : "button"}
      accessibilityLabel={selecting ? undefined : accessibilityLabel}
      testID={testID}
      tabIndex={selecting ? -1 : undefined}
      style={corners}
      data-title={titlePosition}
      className={cn(PRESS, "group focus-visible:ring-ring", rounded)}
    >
      {card}
    </Pressable>
  );
}
