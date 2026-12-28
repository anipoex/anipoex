import { createModifier } from "@expo/ui/swift-ui/modifiers";

/**
 * SwiftUI's `buttonRepeatBehavior(.enabled)` (`modules/modifiers`): held, the
 * button reruns its `onPress`. iOS 17 and later; before, a hold is one tap.
 */
export const buttonRepeatBehavior = () =>
  createModifier("buttonRepeatBehavior");
