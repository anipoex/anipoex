import { usePathname } from "expo-router";
import { useEffect } from "react";
import { shownPath$ } from "../state/scan-views";

/** The route on screen, for the scan toasts to hide where it shows them. */
export function ScanCover() {
  const pathname = usePathname();
  useEffect(() => {
    shownPath$.set(pathname);
  }, [pathname]);
  return null;
}
