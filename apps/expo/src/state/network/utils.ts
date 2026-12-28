import type { AppStateStatus, PlatformOSType } from "react-native";

/** Off screen, Android blocks the app's network and iOS suspends it, so a failure
 * there says nothing about AniList; a hidden web page keeps its network. */
export function failureCounts(os: PlatformOSType, appState: AppStateStatus) {
  return os === "web" || appState === "active";
}

/** What an on-screen retry asks: Android reads a blocked app's network as none
 * and sends no event when it lifts the block, so "disconnected" is read again. */
export function retryCheck({
  system,
  reachable,
}: {
  system: boolean;
  reachable: boolean;
}) {
  if (!system) return "system";
  if (!reachable) return "anilist";
}

/** What a re-read after the drop grace does; `stale` when the network came
 * back while it ran, so its answer is older than the one applied. */
export function dropOutcome(
  isConnected: boolean | null | undefined,
  stale: boolean,
) {
  if (stale) return;
  return isConnected === false ? "offline" : "apply";
}
