import { observable } from "@legendapp/state";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useTabTrigger } from "expo-router/ui";
import { useLayoutEffect, useState } from "react";
import { ROUTES, type TabName } from "./constants";

type TabTrigger = ReturnType<typeof useTabTrigger>;

/** The URL as the rail shows it: items read the slice they draw. */
export const route$ = observable({
  // Tabs reads it before RouteSync renders: a cold reader load showed the rail.
  pathname: globalThis.location?.pathname ?? "",
  list: undefined as string | undefined,
  filter: undefined as string | undefined,
  tab: ROUTES[0].name as TabName,
});

/** The latest tab trigger, for clicks: route$ would call its functions. */
export const tabs: { trigger?: TabTrigger } = {};

/**
 * The one reader of the router for the rail and the dock: expo-router's hooks
 * re-render on any URL change, so only this empty leaf does.
 */
export function RouteSync() {
  const pathname = usePathname();
  const { list, filter } = useGlobalSearchParams<{
    list?: string;
    filter?: string;
  }>();
  const trigger = useTabTrigger({ name: ROUTES[0].name });
  const tab =
    ROUTES.find(({ name }) => trigger.getTrigger(name)?.isFocused)?.name ??
    ROUTES[0].name;

  // The rail's first render comes before any effect: seed it, or a cold load
  // paints Home lit for a frame.
  useState(() => route$.set({ pathname, list, filter, tab }));
  // Before paint, so a switch never shows the old tab lit.
  useLayoutEffect(() => {
    tabs.trigger = trigger;
    route$.set({ pathname, list, filter, tab });
  });
  return null;
}
