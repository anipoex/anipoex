// Registers the extra themes, which the `observe` below sets on load. Here, and
// first, because expo-router loads this file before `app/_layout`'s own import.
import "@/global.css";

import { observable, observe } from "@legendapp/state";
import { synced } from "@legendapp/state/sync";
import { startTransition } from "react";
import { Appearance, Platform } from "react-native";
import { Uniwind } from "uniwind";
import { settings$ } from "../settings";
import { familyTheme, type ThemeMode } from "./constants";

/** The device's scheme, re-read whenever the OS flips. */
const scheme$ = observable(
  synced({
    get: (): ThemeMode => {
      // A `light`/`dark` theme pins Appearance, and `getColorScheme` then
      // reports the pin. `unspecified` restores the OS value.
      if (
        Platform.OS !== "web" &&
        settings$.theme.preference.peek() === "system"
      ) {
        Appearance.setColorScheme("unspecified");
      }

      return Appearance.getColorScheme() === "dark" ? "dark" : "light";
    },
    subscribe: ({ refresh }) => {
      const subscription = Appearance.addChangeListener(refresh);

      return () => subscription.remove();
    },
  }),
);

/** The mode actually being painted, with `system` resolved. */
const themeMode$ = observable((): ThemeMode => {
  const preference = settings$.theme.preference.get();
  return preference === "system" ? scheme$.get() : preference;
});

observe(() => {
  const mode = themeMode$.get();
  const theme = familyTheme(settings$.theme.family.get(), mode);

  // `ink` is Uniwind's own adaptive pair, so hand `system` straight to it.
  const next =
    settings$.theme.preference.get() === "system" &&
    (theme === "light" || theme === "dark")
      ? "system"
      : theme;
  // Uniwind re-renders by useReducer: in a transition, the pick shows first.
  startTransition(() => Uniwind.setTheme(next));

  // Uniwind pins Appearance only for `light`/`dark`; native sheets follow it.
  if (Platform.OS !== "web" && settings$.theme.preference.get() !== "system")
    Appearance.setColorScheme(mode);

  const hasWindow = typeof window !== "undefined";
  if (Platform.OS === "web" && hasWindow) {
    const root = document.documentElement;
    root.style.colorScheme = mode;
    // Uniwind scopes `dark:` to `.dark`: a family's dark half needs it too.
    root.classList.toggle("dark", mode === "dark");
  }
});
