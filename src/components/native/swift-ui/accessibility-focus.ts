import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * VoiceOver's focus to the element labelled `label`, whenever `label` changes
 * (`modules/modifiers`); nothing while it rests on another element of this view.
 */
export const accessibilityFocus = (label: string | undefined) =>
  createModifier("accessibilityFocus", { label });
