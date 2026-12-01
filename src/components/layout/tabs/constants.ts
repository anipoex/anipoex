import type Lucide from "@react-native-vector-icons/lucide";
import type { ComponentProps } from "react";

type LucideIconProps = ComponentProps<typeof Lucide>["name"];
type Route = {
  name: string;
  href: string;
  label: string;
  icon: {
    default: LucideIconProps;
    selected: LucideIconProps;
  };
};

// The rail draws it apart, in its footer.
export const SETTINGS_ROUTE = {
  name: "settings",
  href: "/settings",
  label: "Settings",
  icon: { default: "settings", selected: "settings-2" },
} as const satisfies Route;

export const ROUTES = [
  {
    name: "home",
    href: "/",
    label: "Home",
    icon: { default: "house", selected: "house-heart" },
  },
  {
    name: "manga",
    href: "/manga",
    label: "Manga",
    icon: { default: "book-open", selected: "book-open-text" },
  },
  {
    name: "extensions",
    href: "/extensions",
    label: "Extensions",
    icon: { default: "puzzle", selected: "puzzle" },
  },
  SETTINGS_ROUTE,
] as const satisfies Route[];

export type TabRoute = (typeof ROUTES)[number];
export type TabName = TabRoute["name"];
/** Switches to a tab, its stack reset, then runs `open` once it shows. */
export type SwitchTo = (tab: TabName, open: () => void) => void;
