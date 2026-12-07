import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { Icons } from "@/components/ui/icon";
import { useActivityIds } from "@/features/activity/hooks/use-activity-ids";
import { badgeCount } from "@/features/activity/utils/badge-count";
import {
  ACTIVITY_FILTERS,
  countsOf,
  FILTER_TITLES,
  parseFilter,
} from "@/features/activity/utils/filters";
import { openPage } from "@/features/settings/utils/open-page";
import type { SettingsPage } from "@/features/settings/utils/settings-pages";
import type { SwitchTo } from "../constants";
import { route$ } from "../route-sync";
import { FilterItem } from "./filter-item";
import { filterHref, useFilterPress } from "./hooks/use-filter-press";

const PATH = "/activity";
// Keeps the settings split at the index plus one page.
const reach = (href: string) => openPage(href as SettingsPage["href"]);

/** Activity as its own row, though a Settings page: its filters under it. */
export function ActivityItem({
  focused,
  inSettings,
  switchTo,
}: {
  /** On Activity or a page pushed from it (Pending). */
  focused: boolean;
  /** The Settings tab is shown, on whichever page. */
  inSettings: boolean;
  switchTo: SwitchTo;
}) {
  const ids = useActivityIds();
  const counts = useMemo(() => countsOf(ids), [ids]);
  const badge = useValue(badgeCount);
  // A shared route: any tab can show it, and its filters change in place.
  const here = useValue(() => route$.pathname.get() === PATH);
  const filter = useValue(() =>
    route$.pathname.get() === PATH ? parseFilter(route$.filter.get()) : null,
  );
  const press = useFilterPress({
    tab: "settings",
    pathname: PATH,
    focused: inSettings || here,
    switchTo,
    reach,
  });

  return (
    <FilterItem
      href={PATH}
      label="Activity"
      icon={Icons.update}
      focused={focused}
      active={focused && !here}
      badge={badge}
      onPress={press({ filter: undefined })}
      rows={ACTIVITY_FILTERS.map((key) => {
        // `all` is the default: kept out of the URL.
        const params = { filter: key === "all" ? undefined : key };
        return {
          key,
          label: FILTER_TITLES[key],
          count: counts[key],
          href: filterHref(PATH, params),
          active: here && filter === key,
          onClick: press(params),
        };
      })}
    />
  );
}
