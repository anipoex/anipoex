import { isWebUrl } from "./is-web-url";

/**
 * A new tab, like `<a target="_blank">`. Not `openBrowserAsync`: its window
 * features (a size) make the browser open a sized popup, not a tab.
 */
export function openExternal(href: string): boolean {
  if (!isWebUrl(href)) return false;
  window.open(href, "_blank", "noopener,noreferrer");
  return true;
}
