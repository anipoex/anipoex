import { cn } from "panelui-native/utils/cn";
import type { ReactNode } from "react";
import { BADGE_TINT, SEMANTIC_COLOR, type SemanticColor } from "../colors";
import { Icon, type IconName } from "../icon";

export interface BadgeProps {
  /** Label or count. Left out, the badge is a bare dot. */
  children?: ReactNode;
  /**
   * `inherit` takes the platform's own badge colors: M3's `error` pair on
   * Android, and `destructive` (the same red) where there is no native badge.
   */
  color?: SemanticColor | "inherit";
  /**
   * Draws this instead of `children`, in a round badge: for a state that has to
   * fit where a word wouldn't. Build it with `Icon.select`.
   */
  icon?: IconName;
  /** A mark drawn in place of `icon` (still required), at its size: a logo. */
  image?: { uri: string };
  /**
   * A status badge with text is a tint of its color, read on a row. Keep the
   * solid fill where it sits on an image, like a count over a cover.
   * @platform web
   */
  solid?: boolean;
  className?: string;
  testID?: string;
}

/** A small, non-interactive status marker — a count, a state, or a bare dot. */
export function Badge({
  children,
  color = "secondary",
  icon,
  image,
  solid,
  className,
}: BadgeProps) {
  const dot = children == null && icon == null;
  const semantic = color === "inherit" ? "destructive" : color;
  const semanticCss = SEMANTIC_COLOR[semantic].className;
  // A dot or a glyph at 8% would vanish: only text badges take the tint.
  const tint = !solid && !dot && !icon ? BADGE_TINT[semantic] : undefined;

  // A span: it sits inline in <p> titles, which can't hold the div of a View.
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full align-middle text-xs font-medium",
        tint ?? [semanticCss.fill, semanticCss.label],
        dot ? "size-2" : icon ? "size-5" : "min-w-5 px-1.5 py-0.5",
        className,
      )}
    >
      {image ? (
        // An img, not RN's Image: a <p> can hold a span's img, not a div.
        <img src={image.uri} alt="" className="size-3" />
      ) : icon ? (
        <Icon name={icon} size={12} inline />
      ) : dot ? null : (
        children
      )}
    </span>
  );
}
