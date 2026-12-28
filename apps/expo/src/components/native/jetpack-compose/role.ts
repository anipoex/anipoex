import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/** The element's role for TalkBack ("Button"), from `modules/modifiers`. */
export const role = (value: "button") =>
  createModifier("role", { role: value });
