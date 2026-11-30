import { usePathname } from "expo-router";
import { NavRail, useNavRail } from "panelui-web/nav-rail";
import type { MouseEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { isRuntimeAvailable } from "@/features/extensions";
import { openPage } from "@/features/settings/utils/open-page";
import { PAGE_ICONS } from "@/features/settings/utils/page-details";
import {
  groupPages,
  pageForPath,
  SETTINGS_PAGES,
  type SettingsPage,
  visiblePages,
} from "@/features/settings/utils/settings-pages";
import type { TabRoute } from "../constants";
import { isModifiedClick, type useTabPress } from "../hooks/use-tab-press";
import { useFollowOpen } from "./hooks/use-follow-open";

// A Sub holds one flat level, so the groups' titles become rules. Activity
// has its own row in the rail.
const GROUPS = [
  SETTINGS_PAGES.filter((page) => !page.group),
  ...groupPages(
    visiblePages(isRuntimeAvailable).filter((page) => page.id !== "activity"),
  ).map(({ pages }) => pages),
];

/** Settings with its pages nested under it, open while one is shown. */
export function SettingsItem({
  item,
  focused,
  onPress,
  switchTab,
}: {
  item: TabRoute;
  focused: boolean;
  onPress: (event: MouseEvent) => void;
  switchTab: ReturnType<typeof useTabPress>["switchTab"];
}) {
  const { collapsed } = useNavRail();
  const pathname = usePathname();
  const [open, setOpen] = useFollowOpen(focused);
  // The index shows Account beside the rail.
  const active = focused ? (pageForPath(pathname) ?? "account") : undefined;

  const openSettingsPage =
    (href: SettingsPage["href"]) => (event: MouseEvent) => {
      if (isModifiedClick(event)) return;
      event.preventDefault();
      if (focused) return openPage(href);
      switchTab("settings", { resetOnFocus: true });
      // The router sees the new tab only once it renders: here openPage hit
      // the old tab's stack ("POP_TO_TOP not handled"), a push lost the index.
      requestAnimationFrame(() => openPage(href));
    };

  // NavRail reads the badge, the list and `active` only from direct children.
  return (
    <NavRail.Item
      href={item.href}
      icon={<Icon name={focused ? item.icon.selected : item.icon.default} />}
      onClick={onPress}
    >
      {item.label}
      {/* Folded, the list is a flyout on hover or focus and never pins. */}
      <NavRail.Sub open={open && !collapsed} onOpenChange={setOpen}>
        {GROUPS.flatMap((pages, index) => [
          index > 0 && (
            <NavRail.Separator
              key={`${pages[0]?.id}-rule`}
              className="my-1 flex-1"
            />
          ),
          ...pages.map((page) => (
            <NavRail.Item
              key={page.id}
              href={page.href}
              active={active === page.id}
              icon={<Icon name={PAGE_ICONS[page.id]} size={16} />}
              onClick={openSettingsPage(page.href)}
            >
              {page.title}
            </NavRail.Item>
          )),
        ])}
      </NavRail.Sub>
    </NavRail.Item>
  );
}
