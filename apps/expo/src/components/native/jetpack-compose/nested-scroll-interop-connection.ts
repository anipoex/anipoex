import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/**
 * Compose's `rememberNestedScrollInteropConnection()` (`modules/modifiers`), on
 * a list's parent in a native form sheet, so the sheet doesn't take its drags.
 */
export const nestedScrollInteropConnection = () =>
  createModifier("nestedScrollInteropConnection", {});
