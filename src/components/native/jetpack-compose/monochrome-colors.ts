import type { MaterialColors } from "@expo/ui/jetpack-compose";
import { requireNativeModule } from "expo";
import type { ThemeMode } from "@/state/theme";

const Modifiers = requireNativeModule<{
  monochromeColors(isDark: boolean): MaterialColors;
}>("Modifiers");
const palettes: Partial<Record<ThemeMode, MaterialColors>> = {};

/**
 * Material's monochrome palette (`modules/modifiers`), cached per mode so it
 * stays the same object: `useMaterialColors`' seed always tints.
 */
export function monochromeColors(mode: ThemeMode) {
  palettes[mode] ??= Modifiers.monochromeColors(mode === "dark");
  return palettes[mode];
}
