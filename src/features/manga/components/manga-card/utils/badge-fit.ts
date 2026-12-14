import type { BadgeSegment } from "@/components/ui/split-badge";

/** A platform's cover badges at the default text size, in points. */
export interface BadgeMetrics {
  /** A segment's padding on each side. */
  padding: number;
  icon: number;
  /** Between a segment's icon or dot and its text. */
  gap: number;
  /** The caption's size. */
  font: number;
  /** Between the cover's edge and a corner badge, on each side. */
  inset: number;
}

/** Maple Mono: every character is 0.6em wide, so a label's width is exact. */
const ADVANCE = 0.6;
const DOT = 6;
/** An icon-only corner badge and the scan loader's circle. */
export const ICON_BADGE = 20;
export const LOADER_BADGE = 24;

/** A split badge's width, its text and icons grown with the system font size. */
export const badgeWidth = (
  segments: Pick<BadgeSegment, "icon" | "label" | "dot">[],
  { padding, icon, gap, font }: BadgeMetrics,
  fontScale: number,
) =>
  segments.reduce(
    (sum, segment) =>
      sum +
      padding * 2 +
      (segment.dot ? DOT + gap : 0) +
      (segment.icon ? icon * fontScale + gap : 0) +
      segment.label.length * font * ADVANCE * fontScale,
    0,
  );

/**
 * Whether a top-left badge fits beside the top-right one, 4 apart; an
 * unsized cover keeps it.
 */
export const fitsBeside = (
  cover: number | undefined,
  left: number,
  right: number,
  inset: number,
) => !cover || left + (right ? right + 4 : 0) <= cover - inset * 2;

/**
 * The rank as it fits beside the top-right badge: whole, without its icon, or
 * not at all.
 */
export const fitRank = <Rank extends Pick<BadgeSegment, "icon" | "label">>(
  rank: Rank | undefined,
  fits: (width: number) => boolean,
  metrics: BadgeMetrics,
  fontScale: number,
) =>
  rank &&
  [rank, { label: rank.label }].find((shown) =>
    fits(badgeWidth([shown], metrics, fontScale)),
  );
