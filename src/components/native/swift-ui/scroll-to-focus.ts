import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * On a `Form` or `List`: while `seeking`, scrolls until a field with
 * `autoFocus` takes focus. A row off screen isn't mounted, so can't be focused.
 * @see modules/modifiers
 */
export const scrollToFocus = (seeking: boolean) =>
  createModifier("scrollToFocus", { seeking });
