import type { ReactElement } from "react";
import type { StackToolbarProps } from "./utils";

export type ToolbarProps = {
  children: ReactElement<StackToolbarProps>;
  /**
   * While an action is in flight, the button that started it shows a loader
   * in place of its icon. Elsewhere, a `tintColor` on the item shows it.
   * @platform web
   */
  loading?: boolean;
};

/**
 * Pass-through on iOS, where UIKit draws `Stack.Toolbar` in the app's tint;
 * Android and web redraw it (`toolbar.android.tsx`, `toolbar.web.tsx`).
 */
export function Toolbar({ children }: ToolbarProps) {
  return children;
}
