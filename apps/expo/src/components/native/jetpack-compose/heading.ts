import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/** Marks a title as a heading for TalkBack, from `modules/modifiers`. */
export const heading = () => createModifier("heading", {});
