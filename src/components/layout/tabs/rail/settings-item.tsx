import { useValue } from "@legendapp/state/react";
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
import type { SwitchTo, TabRoute } from "../constants";
import { isModifiedClick } from "../hooks/use-tab-press";
import { route$ } from "../route-sync";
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
  switchTo,
}: {
  item: TabRoute;
  focused: boolean;
  onPress: (event: MouseEvent) => void;
  switchTo: SwitchTo;
}) {
  const { collapsed } = useNavRail();
  const [open, setOpen] = useFollowOpen(focused);
  const page = useValue(() => pageForPath(route$.pathname.get()));
  // The index shows Account beside the rail.
  const active = focused ? (page ?? "account") : undefined;

  const openSettingsPage =
    (href: SettingsPage["href"]) => (event: MouseEvent) => {
      if (isModifiedClick(event)) return;
      event.preventDefault();
      if (focused) return openPage(href);
      switchTo("settings", () => openPage(href));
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
