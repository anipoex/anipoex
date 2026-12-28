import { createModifier } from "@expo/ui/jetpack-compose/modifiers";

/** SwiftUI's unit point: 0–1 of the width and height. */
interface UnitPoint {
  x: number;
  y: number;
}

export interface LinearGradientOptions {
  colors: string[];
  /** One per color, 0–1 ascending; evenly spread when left out. */
  locations?: number[];
  /** Default top center. */
  startPoint?: UnitPoint;
  /** Default bottom center. */
  endPoint?: UnitPoint;
}

/**
 * A gradient behind any Compose component (`modules/modifiers`), taking
 * `ramp()`'s stops; an RN `LinearGradient` there would need an `RNHostView`.
 */
export const linearGradient = (options: LinearGradientOptions) =>
  createModifier("linearGradient", { ...options });
