import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/** What TalkBack reads as the element's state ("Collapsed"), from `modules/modifiers`. */
export const stateDescription = (value: string) =>
  createModifier("stateDescription", { stateDescription: value });
