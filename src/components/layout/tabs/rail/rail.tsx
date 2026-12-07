import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { NavRail } from "panelui-web/nav-rail";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";
import { pageForPath } from "@/features/settings/utils/settings-pages";
import { themeMode$ } from "@/state/theme";
import { ROUTES, SETTINGS_ROUTE, type TabName } from "../constants";
import { useTabPress } from "../hooks/use-tab-press";
import { route$, tabs } from "../route-sync";
import { ActivityItem } from "./activity-item";
import { ExtensionsItem } from "./extensions-item";
import { MangaItem } from "./manga-item";
import { SettingsItem } from "./settings-item";
import { StatsItem } from "./stats-item";

const [HOME, MANGA, EXTENSIONS] = ROUTES;
// Activity's and Stats' rows own these screens: no tab's row reopens on them.
const OWNED_SCREENS = ["activity", "settings/pending", "stats"];

const MARK = {
  light: require("@/assets/images/splash-icon.png"),
  dark: require("@/assets/images/splash-icon-dark.png"),
};

/** The app's destinations beside the page, from md. */
export function Rail({ className }: { className?: string }) {
  const { focused, press } = useTabPress();
  const pending = useRef<{ tab: TabName; open: () => void }>(undefined);
  // The router reads a switched-to tab only once it renders, which a frame
  // can beat (AGENTS.md): route when the tab shows as focused.
  useEffect(() => {
    const run = pending.current;
    pending.current = undefined;
    if (run?.tab === focused) run.open();
  }, [focused]);
  const switchTo = (tab: TabName, open: () => void) => {
    // Activity's row shows Settings' tab: no switch would come to run it.
    if (route$.tab.peek() === tab) return open();
    tabs.trigger?.switchTab(tab, { resetOnFocus: true });
    pending.current = { tab, open };
  };
  const page = useValue(() => pageForPath(route$.pathname.get()));
  const inSettings = focused === "settings";
  // Shared screens any tab can push: their own rows light in place of the tab.
  const onActivity = page === "activity";
  const onStats = useValue(() => route$.pathname.get() === "/stats");
  const lit = onActivity || onStats ? undefined : focused;

  return (
    <NavRail aria-label="Main" className={className}>
      <NavRail.Header>
        <NavRail.Brand icon={<BrandMark />}>Anipoex</NavRail.Brand>
        <NavRail.Trigger />
      </NavRail.Header>
      <NavRail.Content>
        <NavRail.Group label="Library">
          <NavRail.Item
            href={HOME.href}
            active={lit === HOME.name}
            icon={
              <Icon
                name={
                  lit === HOME.name ? HOME.icon.selected : HOME.icon.default
                }
              />
            }
            onClick={press(HOME.name, OWNED_SCREENS)}
          >
            {HOME.label}
          </NavRail.Item>
          <MangaItem
            item={MANGA}
            focused={lit === MANGA.name}
            onPress={press(MANGA.name, OWNED_SCREENS)}
            switchTo={switchTo}
          />
          <ExtensionsItem
            item={EXTENSIONS}
            focused={lit === EXTENSIONS.name}
            onPress={press(EXTENSIONS.name, OWNED_SCREENS)}
            switchTo={switchTo}
          />
          <ActivityItem
            focused={onActivity}
            inSettings={inSettings}
            switchTo={switchTo}
          />
          <StatsItem
            focused={onStats}
            inSettings={inSettings}
            switchTo={switchTo}
          />
        </NavRail.Group>
      </NavRail.Content>
      <NavRail.Footer>
        <NavRail.Separator className="mb-1" />
        <SettingsItem
          item={SETTINGS_ROUTE}
          focused={lit === "settings"}
          onPress={press("settings", OWNED_SCREENS)}
          switchTo={switchTo}
        />
      </NavRail.Footer>
      <NavRail.Rail />
    </NavRail>
  );
}

/** Follows the painted mode, so Moon's and Grass's dark halves too. */
function BrandMark() {
  const dark = useValue(() => themeMode$.get() === "dark");

  return (
    <Image
      source={dark ? MARK.dark : MARK.light}
      contentFit="contain"
      className="size-4.5"
    />
  );
}
