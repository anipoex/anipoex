import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import type { MouseEvent } from "react";
import type { TabName, TabRoute } from "../constants";
import { route$, tabs } from "../route-sync";

/** A click the browser should handle itself: a new tab or window. */
export const isModifiedClick = (event: MouseEvent) =>
  event.button !== 0 ||
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey;

/** The focused tab, and a click that switches to a tab or pops it to root. */
export function useTabPress() {
  const focused = useValue(route$.tab);

  /** `resetFrom`: screens another row owns, which the tab never reopens on. */
  const press =
    (name: TabName, resetFrom: string[] = []) =>
    (event: MouseEvent) => {
      if (isModifiedClick(event)) return;
      event.preventDefault();
      const trigger = tabs.trigger?.getTrigger(name);
      const stack = trigger?.route?.state;
      const top = stack?.routes[stack.index ?? stack.routes.length - 1]?.name;
      // Not `router.navigate`: it pushes a second screen.
      if (!trigger?.isFocused)
        tabs.trigger?.switchTab(name, {
          resetOnFocus: !!top && resetFrom.includes(top),
        });
      else if (trigger.route?.state?.index)
        router.dismissTo(trigger.resolvedHref as TabRoute["href"]);
    };

  return { focused, press };
}
