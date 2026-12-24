import { unsyncedSummary } from "@/features/sync/state/unsynced";
import { network$ } from "@/state/network";
import { stuckCount } from "./to-send";

/**
 * What the Settings badges count: each change not sent, and the gist as one
 * when it waits for the connection. A folder syncs offline, so it never counts.
 */
export const badgeCount = () =>
  stuckCount() +
  (!network$.online.get() && unsyncedSummary("gist") !== "" ? 1 : 0);
