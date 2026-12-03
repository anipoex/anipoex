import { useValue } from "@legendapp/state/react";
import type { MouseEvent } from "react";
import {
  countExtensions,
  EXTENSION_FILTERS,
  extensions$,
  FILTER_TITLES,
  parseFilter,
} from "@/features/extensions";
import type { SwitchTo, TabRoute } from "../constants";
import { route$ } from "../route-sync";
import { FilterItem } from "./filter-item";
import { filterHref, useFilterPress } from "./hooks/use-filter-press";

const PATH = "/extensions";

/** Extensions with its filters nested under it. */
export function ExtensionsItem({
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
  const extensions = useValue(extensions$);
  const here = useValue(() => route$.pathname.get() === PATH);
  const filter = useValue(() =>
    route$.pathname.get() === PATH ? parseFilter(route$.filter.get()) : null,
  );
  const press = useFilterPress({
    tab: "extensions",
    pathname: PATH,
    focused,
    switchTo,
  });
  // Empty means not loaded yet: no counts rather than zeros.
  const counts = extensions.length ? countExtensions(extensions) : null;

  return (
    <FilterItem
      href={item.href}
      label={item.label}
      icon={focused ? item.icon.selected : item.icon.default}
      focused={focused}
      active={focused && !here}
      badge={counts?.updates}
      onPress={onPress}
      rows={EXTENSION_FILTERS.map((key) => {
        // `all` is the default: kept out of the URL.
        const params = { filter: key === "all" ? undefined : key };
        return {
          key,
          label: FILTER_TITLES[key],
          count: counts?.[key],
          highlight: key === "updates",
          href: filterHref(PATH, params),
          active: filter === key,
          onClick: press(params),
        };
      })}
    />
  );
}
