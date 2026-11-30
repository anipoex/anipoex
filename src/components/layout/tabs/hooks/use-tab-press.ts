import { router } from "expo-router";
import { useTabTrigger } from "expo-router/ui";
import type { MouseEvent } from "react";
import { ROUTES, type TabName, type TabRoute } from "../constants";

/** A click the browser should handle itself: a new tab or window. */
export const isModifiedClick = (event: MouseEvent) =>
  event.button !== 0 ||
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey;

/** The focused tab, and a click that switches to a tab or pops it to root. */
export function useTabPress() {
  const { switchTab, getTrigger } = useTabTrigger({ name: ROUTES[0].name });
  const focused =
    ROUTES.find(({ name }) => getTrigger(name)?.isFocused)?.name ??
    ROUTES[0].name;

  /** `resetFrom`: screens another row owns, which the tab never reopens on. */
  const press =
    (name: TabName, resetFrom: string[] = []) =>
    (event: MouseEvent) => {
      if (isModifiedClick(event)) return;
      event.preventDefault();
      const trigger = getTrigger(name);
      const stack = trigger?.route?.state;
      const top = stack?.routes[stack.index ?? stack.routes.length - 1]?.name;
      // Not `router.navigate`: it pushes a second screen.
      if (!trigger?.isFocused)
        switchTab(name, { resetOnFocus: !!top && resetFrom.includes(top) });
      else if (trigger.route?.state?.index)
        router.dismissTo(trigger.resolvedHref as TabRoute["href"]);
    };

  return { focused, press, switchTab };
}
