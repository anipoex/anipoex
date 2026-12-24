import { Platform } from "react-native";
import { desktop } from "@/utils/desktop";
import { mangaupdatesTracker } from "./mangaupdates/tracker";
import type { Tracker, TrackerId } from "./tracker";

/** Every site saves can also go to. */
export const trackers: Tracker[] = [mangaupdatesTracker];

export function trackerOf(id: TrackerId): Tracker {
  const tracker = trackers.find((t) => t.id === id);
  if (!tracker) throw new Error(`No tracker for ${id}`);
  return tracker;
}

/** Some sites refuse browser pages; desktop asks through its main process. */
export const canReach = (tracker: Tracker) =>
  !tracker.noBrowser || Platform.OS !== "web" || !!desktop;
