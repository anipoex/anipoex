import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * VoiceOver's focus to the element labelled `label` when it changes, unless the
 * user moved it after VoiceOver's own move off what left as `armed` turned on.
 * @see modules/modifiers
 */
export const accessibilityFocus = (label: string | undefined, armed: boolean) =>
  createModifier("accessibilityFocus", { label, armed });
