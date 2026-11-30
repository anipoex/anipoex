import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { useTabPress } from "@/components/layout/tabs/hooks/use-tab-press";
import { openPage } from "@/features/settings/utils/open-page";
import type { SettingsPage } from "@/features/settings/utils/settings-pages";
import { shownPath$ } from "../state/scan-views";
import { sourceListHref } from "../utils/source-list-href";

const ACTIVITY = "/settings/activity?filter=scans" as SettingsPage["href"];

let open: (mangaId: number | null) => void = () => {};

/**
 * Opens what a scan's toast shows: the manga's source list over its detail
 * (`null`, the Reading scan: Activity).
 */
export const openScan = (mangaId: number | null) => open(mangaId);

/**
 * Hands the route on screen to the scan toasts and opens their targets. It
 * sits in the tabs, which the toasts don't, for `switchTab`.
 */
export function ScanCover() {
  const pathname = usePathname();
  const { focused, switchTab } = useTabPress();

  useEffect(() => {
    shownPath$.set(pathname);
  }, [pathname]);

  useEffect(() => {
    open = (mangaId) => {
      if (mangaId == null) {
        if (focused === "settings") return openPage(ACTIVITY);
        switchTab("settings", { resetOnFocus: true });
        // The router sees the new tab only once it renders (AGENTS.md).
        return requestAnimationFrame(() => openPage(ACTIVITY));
      }
      const detail = `/manga/${mangaId}` as const;
      if (pathname === detail) return router.push(sourceListHref(mangaId));
      // From another tab, `/manga/<id>` resolves to Home's stack, with no
      // screen under the detail to go back to.
      const push = () => {
        router.push(detail);
        router.push(sourceListHref(mangaId));
      };
      if (focused === "manga") return push();
      switchTab("manga", { resetOnFocus: false });
      requestAnimationFrame(push);
    };
  }, [pathname, focused, switchTab]);

  return null;
}
