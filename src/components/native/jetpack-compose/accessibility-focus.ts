import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * TalkBack's focus to the node with text `label` when it changes, unless it's
 * on another node of this Host; focus outside it (the tab bar) counts as lost.
 * @see modules/modifiers
 */
export const accessibilityFocus = (label: string | undefined) =>
  createModifier("accessibilityFocus", { label });
