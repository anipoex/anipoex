import type { MaterialColors } from "@expo/ui/jetpack-compose";
import { useValue } from "@legendapp/state/react";
import { isLiquidGlassAvailable } from "expo-glass-effect";
import type { NativeStackNavigationOptions, Stack, Theme } from "expo-router";
import type { NativeTabsProps } from "expo-router/native-tabs";
import type { ComponentProps } from "react";
import { Platform } from "react-native";
import { type ThemeColor, useThemeColor } from "@/hooks/use-theme-color";
import { themeMode$ } from "@/state/theme";
import { useFontFamily, useNavigationFonts } from "../use-font";

export function useThemeM3Colors(_name?: ThemeColor) {
  return null as MaterialColors | null;
}

/**
 * Ink's monochrome M3 palette, which the Host lays over its seed.
 * @platform android
 */
export function useMonochromeColors() {
  return undefined as MaterialColors | undefined;
}

export function useNativeTabsTheme(): NativeTabsProps {
  const [primary, surface, mutedForeground] = useThemeColor([
    "primary",
    "surface",
    "muted-foreground",
  ]);
  const fontFamily = useFontFamily("medium");

  return {
    tintColor: primary,
    backgroundColor: surface,
    labelStyle: {
      default: { color: mutedForeground, fontFamily },
      selected: { color: primary, fontFamily },
    },
    iconColor: { default: mutedForeground, selected: primary },
  };
}

export function useNavigationTheme(): Theme {
  const mode = useValue(themeMode$);
  const [primary, background, card, foreground, border, destructive] =
    useThemeColor([
      "primary",
      "background",
      "card",
      "foreground",
      "border",
      "destructive",
    ]);
  const fonts = useNavigationFonts();

  return {
    dark: mode === "dark",
    colors: {
      primary,
      // Web screens let the layout's surface show (the NavRail.Inset card);
      // the body paints the background.
      background: Platform.OS === "web" ? "transparent" : background,
      card,
      text: foreground,
      border,
      notification: destructive,
    },
    fonts,
  };
}

export function useStackTheme(): NativeStackNavigationOptions {
  const foreground = useThemeColor("foreground");

  return {
    headerTintColor: foreground,
    // Unset on web too: there it's the bar that fades out at its edge.
    headerBlurEffect:
      isLiquidGlassAvailable() || Platform.OS === "web"
        ? undefined
        : "systemChromeMaterial",
    headerShadowVisible: false,
    headerTransparent: true,
    headerBackButtonDisplayMode: "minimal",
  };
}

export function useStackSearchBarTheme(): ComponentProps<
  typeof Stack.SearchBar
> {
  return {};
}
