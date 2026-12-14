import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * VoiceOver's focus to the element labelled `label`, or `fallback` said if the
 * user moved it since `watching`, past VoiceOver's own move at `armed`.
 * @see modules/modifiers
 */
export const accessibilityFocus = (
  label: string | undefined,
  options: { watching: boolean; armed: boolean; fallback?: string },
) => createModifier("accessibilityFocus", { label, ...options });
