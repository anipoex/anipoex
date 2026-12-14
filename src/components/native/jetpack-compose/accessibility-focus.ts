import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * TalkBack's focus to the node with text `label`, or `fallback` said if the
 * user moved it since `watching`, past TalkBack's own move at `armed`.
 * @see modules/modifiers
 */
export const accessibilityFocus = (
  label: string | undefined,
  options: { watching: boolean; armed: boolean; fallback?: string },
) => createModifier("accessibilityFocus", { label, ...options });
