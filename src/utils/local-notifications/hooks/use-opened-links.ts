import { type Href, router, useNavigationContainerRef } from "expo-router";
import { useEffect } from "react";
import { focusedRoutes, routePath } from "../utils";

interface Opener {
  addListener(
    event: "onOpen",
    listener: (event: { url: string }) => void,
  ): { remove(): void };
}

/**
 * Opens a tapped notification's link while the app runs; the one that
 * launched it comes as the listener is added.
 */
export function useOpenedLinks(native: Opener) {
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    const sub = native.addListener("onOpen", ({ url }) => {
      const options = navigation.getCurrentOptions() as
        | { presentation?: string }
        | undefined;
      const sheet = options?.presentation === "formSheet";
      // A screen pushed over a native sheet opens inside the sheet.
      if (sheet) router.dismiss();
      // The dismiss is queued, so the screen left on top is the one under it.
      const top = focusedRoutes(navigation.getRootState()).at(sheet ? -2 : -1);
      const href = url.replace(/^[\w+.-]+:\/\//, "/");
      const [path, query] = href.split("?");
      // Routed here, not by Linking: dev and release builds share the scheme,
      // so Android asked which app should open it.
      // The screen on top takes the link's params instead of a second copy. Not
      // `dangerouslySingular`: it also drops every deeper copy of the route.
      // `setParams` isn't queued, so over a sheet it would land on the sheet.
      if (top && path === routePath(top) && !(sheet && query)) {
        if (query)
          router.setParams(Object.fromEntries(new URLSearchParams(query)));
      } else {
        router.push(href as Href);
      }
    });
    return () => sub.remove();
  }, [native, navigation]);
}
