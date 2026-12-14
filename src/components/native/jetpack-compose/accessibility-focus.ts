import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * TalkBack's focus to the node with text `label` when it changes, unless the
 * user moved it after TalkBack's own move off what left as `armed` turned on.
 * @see modules/modifiers
 */
export const accessibilityFocus = (label: string | undefined, armed: boolean) =>
  createModifier("accessibilityFocus", { label, armed });
