import { Platform } from "react-native";
import { desktop } from "@/utils/desktop";
import { mangaupdatesTracker } from "./mangaupdates/tracker";
import type { Tracker, TrackerId } from "./tracker";

/** Every site saves can also go to. */
export const trackers: Tracker[] = [mangaupdatesTracker];

/** The tracker a key or a row names; none for AniList and local ones. */
export const findTracker = (id: string | null | undefined) =>
  trackers.find((t) => t.id === id);

export function trackerOf(id: TrackerId): Tracker {
  const tracker = findTracker(id);
  if (!tracker) throw new Error(`No tracker for ${id}`);
  return tracker;
}

/** Some sites refuse browser pages; desktop asks through its main process. */
export const canReach = (tracker: Tracker) =>
  !tracker.noBrowser || Platform.OS !== "web" || !!desktop;
