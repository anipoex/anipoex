import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * VoiceOver's focus to the element labelled `label`, whenever `label` changes
 * (`modules/modifiers`). SwiftUI can't focus an element it didn't mark.
 */
export const accessibilityFocus = (label: string | undefined) =>
  createModifier("accessibilityFocus", { label });
