import { type NativeStackNavigationOptions, Stack } from "expo-router";
import { Platform } from "react-native";
import { header } from "@/components/layout/header";
import { mangaStackScreens } from "@/features/manga/utils/manga-stack-screens";
import { useSettingsSplit } from "@/features/settings/hooks/use-settings-split";
import { useStackTheme, useThemeM3Colors } from "@/hooks/use-theme";

// Each tab's own first screen, also under a link straight to a deeper one. A
// group's key is its name without the parentheses; `anchor` is Home's.
export const unstable_settings = {
  anchor: "index",
  manga: { anchor: "manga/index" },
  settings: { anchor: "settings/index" },
  extensions: { anchor: "extensions/index" },
};

// Pending and Languages keep their back: they're pushed even beside the rail's
// list, from Sources or a toast.
const SHARED_PAGES = ["settings/sync", "activity", "stats", "settings/layout"];
// Only Settings opens these, so they sit in its own group: a reload lands there.
const OWN_PAGES = [
  "account",
  "appearance",
  "about",
  "sources",
  "downloads",
].map((page) => `settings/${page}`);

/** Every tab's stack holds every shared screen: a push opens in the tab shown. */
export default function Layout({ segment }: { segment: string }) {
  const stackTheme = useStackTheme();
  const m3 = useThemeM3Colors();
  // Beside the rail's list a page replaces the last one: nothing to go back to.
  const split = useSettingsSplit() && segment === "(settings)";
  const sheet = Platform.select<NativeStackNavigationOptions>({
    web: { presentation: "transparentModal", headerShown: false },
    ios: {
      presentation: "formSheet",
      headerShown: false,
      sheetGrabberVisible: true,
      sheetAllowedDetents: [0.5, 1],
    },
    default: {
      presentation: "formSheet",
      headerShown: false,
      sheetAllowedDetents: [0.5, 1],
      sheetCornerRadius: 28,
      contentStyle: { backgroundColor: m3?.surfaceContainerLow },
    },
  });

  // Not in useStackTheme: `header` imports Icon and Host, which import it.
  return (
    <Stack screenOptions={{ ...stackTheme, header }}>
      {mangaStackScreens(m3)}
      {[...SHARED_PAGES, ...(segment === "(settings)" ? OWN_PAGES : [])].map(
        (page) => (
          <Stack.Screen
            key={page}
            name={page}
            options={{ headerBackVisible: !split }}
          />
        ),
      )}
      {/* Each sheet is its own tab's, over the list it edits. */}
      {segment === "(manga)" && (
        <Stack.Screen name="manga/custom-lists" options={sheet} />
      )}
      {segment === "(extensions)" && (
        <Stack.Screen name="extensions/repos" options={sheet} />
      )}
    </Stack>
  );
}
