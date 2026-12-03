import { type Href, router } from "expo-router";
import type { MouseEvent } from "react";
import type { SwitchTo, TabName } from "../../constants";
import { isModifiedClick } from "../../hooks/use-tab-press";
import { route$ } from "../../route-sync";

type Params = Record<string, string | undefined>;

/** A filter row's link, for a click the browser opens in a new tab. */
export const filterHref = (pathname: string, params: Params) => {
  const query = new URLSearchParams(
    Object.entries(params).filter(
      (entry): entry is [string, string] => entry[1] != null,
    ),
  ).toString();
  return query ? `${pathname}?${query}` : pathname;
};

/**
 * Clicks on a filter row: set in place on `pathname`, reached through
 * `reach` (back down the stack by default) from deeper or from another tab.
 */
export function useFilterPress({
  tab,
  pathname,
  focused,
  switchTo,
  reach = (href) => router.dismissTo(href as Href),
}: {
  tab: TabName;
  pathname: string;
  /** Its tab is the one shown. */
  focused: boolean;
  switchTo: SwitchTo;
  reach?: (href: string) => void;
}) {
  return (params: Params) => (event: MouseEvent) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    if (focused && route$.pathname.peek() === pathname)
      return router.setParams(params);
    const href = filterHref(pathname, params);
    if (focused) return reach(href);
    switchTo(tab, () => reach(href));
  };
}
