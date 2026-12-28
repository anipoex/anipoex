import type { ActivitySection } from "./filters";
import { downloadIds, queuedIds, runningIds, skippedIds } from "./ids";
import { syncKeys } from "./sync-keys";
import { unsentIds, waitingIds } from "./to-send";

/** Each section's ids, joined. */
export const SECTION_IDS: Record<ActivitySection, () => string> = {
  running: runningIds,
  queue: queuedIds,
  downloads: downloadIds,
  skipped: skippedIds,
  entries: waitingIds,
  unsent: unsentIds,
  sync: syncKeys,
};
