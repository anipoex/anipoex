import type { AppStateStatus, PlatformOSType } from "react-native";

/** Off screen, Android blocks the app's network and iOS suspends it, so a failure
 * there says nothing about AniList; a hidden web page keeps its network. */
export function failureCounts(os: PlatformOSType, appState: AppStateStatus) {
  return os === "web" || appState === "active";
}
