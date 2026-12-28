import { createModifierWithEventListener } from "@expo/ui/jetpack-compose/modifiers";

/** `detectTapGestures` (`modules/modifiers`): a tap TalkBack never sees. */
export const onTap = (handler: () => void) =>
  createModifierWithEventListener("onTap", handler);
