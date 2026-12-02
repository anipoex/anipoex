import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/** Hides the element from TalkBack, from `modules/modifiers`. */
export const clearAndSetSemantics = () =>
  createModifier("clearAndSetSemantics", {});
