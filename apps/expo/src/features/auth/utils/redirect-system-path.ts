import { upgradeMangaPath } from "@/features/manga/utils/manga-key";

/**
 * Decides what an incoming deep link should navigate to.
 *
 * @see https://docs.expo.dev/router/advanced/native-intent/
 * @see https://github.com/expo/router/issues/157
 */
export function redirectSystemPath({ path }: { path: string }): string {
  // Any scheme, not just ours: these links are already routed to this app.
  const local = path.replace(/^[\w+.-]+:\/\//, "/");
  if (local.replace(/[?#].*$/, "") === "/auth") return "/";
  // A notification or Live Activity posted by a build from before keys.
  const upgraded = upgradeMangaPath(local);
  return upgraded === local ? path : upgraded;
}
