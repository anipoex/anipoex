import { useMaterialColors } from "@expo/ui/jetpack-compose";
import { useValue } from "@legendapp/state/react";
import type { NativeStackNavigationOptions, Stack, Theme } from "expo-router";
import type { NativeTabsProps } from "expo-router/native-tabs";
import type { ComponentProps } from "react";
import { useUniwind } from "uniwind";
import { monochromeColors } from "@/components/native/jetpack-compose/monochrome-colors";
import { type ThemeColor, useThemeColor } from "@/hooks/use-theme-color";
import { familyTheme, themeMode$ } from "@/state/theme";
import { useFontFamily, useNavigationFonts } from "../use-font";

/**
 * Ink's greys, which a seed would tint teal. Read from the theme in scope, so a
 * `ScopedTheme` preview of another family keeps its seed.
 */
export function useMonochromeColors() {
  const mode = useValue(themeMode$);
  const { theme } = useUniwind();
  // Either half: Uniwind switches in a transition, after `mode` has moved on.
  const ink =
    theme === familyTheme("ink", "light") ||
    theme === familyTheme("ink", "dark");
  return ink ? monochromeColors(mode) : undefined;
}

export function useThemeM3Colors(name: ThemeColor = "primary") {
  const mode = useValue(themeMode$);
  const primary = useThemeColor(name);
  const seeded = useMaterialColors({ seedColor: primary, colorScheme: mode });
  const monochrome = useMonochromeColors();
  return (name === "primary" && monochrome) || seeded;
}

export function useNativeTabsTheme(): NativeTabsProps {
  const m3 = useThemeM3Colors();
  const fontFamily = useFontFamily("medium");

  return {
    tintColor: m3.primary,
    backgroundColor: m3.surfaceContainer,
    indicatorColor: m3.secondaryContainer,
    rippleColor: m3.secondaryContainer,
    labelStyle: {
      default: { color: m3.onSurfaceVariant, fontFamily },
      selected: { color: m3.secondary, fontFamily },
    },
    iconColor: {
      default: m3.onSurfaceVariant,
      selected: m3.onSecondaryContainer,
    },
  };
}

export function useNavigationTheme(): Theme {
  const m3 = useThemeM3Colors();
  const fonts = useNavigationFonts();

  return {
    dark: useValue(themeMode$) === "dark",
    colors: {
      primary: m3.primary,
      background: m3.background,
      card: m3.surface,
      text: m3.onSurface,
      border: m3.outline,
      notification: m3.error,
    },
    fonts,
  };
}

export function useStackTheme(): NativeStackNavigationOptions {
  const m3 = useThemeM3Colors();

  return {
    headerTintColor: m3.onSurface,
    headerShadowVisible: false,
    headerTransparent: true,
  };
}

export function useStackSearchBarTheme(): ComponentProps<
  typeof Stack.SearchBar
> {
  const m3 = useThemeM3Colors();

  return {
    textColor: m3.onSurface,
    hintTextColor: m3.onSurfaceVariant,
    headerIconColor: m3.onSurface,
  };
}
