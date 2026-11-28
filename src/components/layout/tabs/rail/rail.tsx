import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { NavRail } from "panelui-web/nav-rail";
import { Icon } from "@/components/ui/icon";
import { themeMode$ } from "@/state/theme";
import { ROUTES, SETTINGS_ROUTE } from "../constants";
import { useTabPress } from "../hooks/use-tab-press";
import { SettingsItem } from "./settings-item";

const MARK = {
  light: require("@/assets/images/splash-icon.png"),
  dark: require("@/assets/images/splash-icon-dark.png"),
};

/** The app's destinations beside the page, from md. */
export function Rail({ className }: { className?: string }) {
  const { focused, press, switchTab } = useTabPress();

  return (
    <NavRail aria-label="Main" className={className}>
      <NavRail.Header>
        <NavRail.Brand icon={<BrandMark />}>Anipoex</NavRail.Brand>
        <NavRail.Trigger />
      </NavRail.Header>
      <NavRail.Content>
        <NavRail.Group label="Library">
          {ROUTES.filter((item) => item !== SETTINGS_ROUTE).map((item) => (
            <NavRail.Item
              key={item.name}
              href={item.href}
              active={focused === item.name}
              icon={
                <Icon
                  name={
                    focused === item.name
                      ? item.icon.selected
                      : item.icon.default
                  }
                />
              }
              onClick={press(item.name)}
            >
              {item.label}
            </NavRail.Item>
          ))}
        </NavRail.Group>
      </NavRail.Content>
      <NavRail.Footer>
        <NavRail.Separator className="mb-1" />
        <SettingsItem
          item={SETTINGS_ROUTE}
          focused={focused === "settings"}
          onPress={press("settings")}
          switchTab={switchTab}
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
