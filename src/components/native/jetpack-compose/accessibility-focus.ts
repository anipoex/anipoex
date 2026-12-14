import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * TalkBack's focus to the node whose text is `label`, whenever `label` changes
 * (`modules/modifiers`); nothing while it rests on another node of this Host.
 */
export const accessibilityFocus = (label: string | undefined) =>
  createModifier("accessibilityFocus", { label });
