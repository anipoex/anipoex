import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * TalkBack's focus to the node with text `label`, unless the user moved
 * it since `watching` (past its own move at `armed`); else `fallback` is said.
 * @see modules/modifiers
 */
export const accessibilityFocus = (
  label: string | undefined,
  options: { watching: boolean; armed: boolean; fallback?: string },
) => createModifier("accessibilityFocus", { label, ...options });
