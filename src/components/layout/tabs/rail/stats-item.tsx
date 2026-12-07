import { NavRail } from "panelui-web/nav-rail";
import type { MouseEvent } from "react";
import { Icon, Icons } from "@/components/ui/icon";
import { openPage } from "@/features/settings/utils/open-page";
import type { SettingsPage } from "@/features/settings/utils/settings-pages";
import type { SwitchTo } from "../constants";
import { isModifiedClick } from "../hooks/use-tab-press";

const PATH = "/stats";
const LABEL = "Stats";

/** Stats under Activity, opened in Settings' stack as Activity is. */
export function StatsItem({
  focused,
  inSettings,
  switchTo,
}: {
  focused: boolean;
  inSettings: boolean;
  switchTo: SwitchTo;
}) {
  const open = () => openPage(PATH as SettingsPage["href"]);
  const onClick = (event: MouseEvent) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    if (inSettings) open();
    else switchTo("settings", open);
  };

  return (
    <NavRail.Item
      href={PATH}
      active={focused}
      icon={<Icon name={Icons.stats} />}
      onClick={onClick}
    >
      {LABEL}
    </NavRail.Item>
  );
}
