import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * Opens and closes the content's height frame by frame, so what is below
 * slides with it; the `animation` after it in the list sets the curve.
 * @see modules/modifiers
 */
export const fold = (open: boolean) => createModifier("fold", { open });
