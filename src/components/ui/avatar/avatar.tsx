import { Avatar as AvatarBase } from "panelui-web/avatar";

export { AVATAR_SIZE } from "./constants";

export interface AvatarProps {
  src?: string | null;
  /** Its initial shows without `src`; left out, the circle stays empty. */
  name?: string;
  /** `xs` 24, `sm` 32, `md` 40 points on native. Default `md`. */
  size?: "xs" | "sm" | "md";
  /**
   * The circle's fill: a theme color on iOS, an M3 color on Android.
   * @platform ios, android
   */
  background?: string;
  /**
   * The initial's color.
   * @platform android
   */
  color?: string;
}

/** A person's picture in a circle, or the first letter of their name. */
export function Avatar({ src, name, size }: AvatarProps) {
  return <AvatarBase src={src ?? undefined} name={name} size={size} />;
}
