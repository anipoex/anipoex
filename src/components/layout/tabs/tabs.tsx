import { useValue } from "@legendapp/state/react";
import { router, usePathname } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Platform } from "react-native";
import { useToastInset } from "@/components/ui/toast";
import { badgeCount } from "@/features/activity/utils/badge-count";
import { updateCount } from "@/features/extensions";
import { ContinueAccessory } from "@/features/manga/components/continue-accessory";
import { HAS_ACCESSORY } from "@/features/manga/components/continue-accessory/constants";
import { openOptionsSheet } from "@/features/manga/screens/manga-list/components/options-sheet";
import { continueReading$ } from "@/features/manga/state/continue-reading";
import { select$ } from "@/features/manga/state/select-mode";
import { useNativeTabsTheme } from "@/hooks/use-theme";

// M3's navigation bar.
const NAV_BAR_HEIGHT = 80;

export function Tabs() {
  const tabTheme = useNativeTabsTheme();
  const pathname = usePathname();
  const continuing = useValue(() => !!continueReading$.get());
  // A string, so Tabs re-renders only when the count changes.
  const pending = useValue(() => String(badgeCount()));
  const updates = useValue(() => String(updateCount()));
  // Hidden while the manga list selects: its toolbar takes the bar's place.
  const selecting = useValue(select$.active);

  const hidden =
    selecting ||
    (Platform.OS === "android"
      ? // Android hides the bar on any page pushed into Manga or Settings.
        /^\/(manga|settings)\/./.test(pathname)
      : pathname.endsWith("/reader"));
  useToastInset(Platform.OS === "android" && !hidden ? NAV_BAR_HEIGHT : 0);

  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      sidebarAdaptable
      hidden={hidden}
      {...tabTheme}
    >
      {HAS_ACCESSORY && continuing && (
        <NativeTabs.BottomAccessory>
          <ContinueAccessory />
        </NativeTabs.BottomAccessory>
      )}
      <NativeTabs.Trigger name="(explore)">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{
            default: "house",
            selected: "house.fill",
          }}
          md={{
            default: "home",
            selected: "in_home_mode",
          }}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="(manga)"
        listeners={{
          tabPress: () => {
            if (pathname === "/manga") {
              openOptionsSheet();
            }
          },
        }}
      >
        <NativeTabs.Trigger.Label>Manga</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{
            default: "book",
            selected: "book.fill",
          }}
          md={{
            default: "book_2",
            selected: "book_5",
          }}
          renderingMode="template"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="(extensions)"
        listeners={{
          tabPress: () => {
            if (pathname === "/extensions") {
              router.push("/extensions/repos");
            }
          },
        }}
      >
        <NativeTabs.Trigger.Label>Extensions</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{
            default: "puzzlepiece.extension",
            selected: "puzzlepiece.extension.fill",
          }}
          md={{ default: "extension", selected: "extension" }}
          renderingMode="template"
        />
        <NativeTabs.Trigger.Badge hidden={updates === "0"}>
          {updates === "0" ? undefined : updates}
        </NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="(settings)">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: "gearshape", selected: "gearshape.fill" }}
          md={{ default: "settings", selected: "settings" }}
          renderingMode="template"
        />
        {/* expo-router drops `hidden` while the badge has text */}
        <NativeTabs.Trigger.Badge hidden={pending === "0"}>
          {pending === "0" ? undefined : pending}
        </NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
