import { batch } from "@legendapp/state";
import { cache } from "@/graphql/client";
import { heldUntil } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { failed, succeeded } from "@/utils/haptics";
import { cachedEntry, cachedTracking } from "../utils/file-entry";
import type { ReadingSave } from "../utils/reading-save";
import {
  type Kept,
  pendingEntries$,
  type Sent,
  saving$,
  sendEntry,
  sendOf,
} from "./pending-entries";
import {
  discardPending,
  queueEdit,
  queueRemoval,
  undoKept,
} from "./queue-entry";
import { holdAfter, send } from "./send-pending";

/**
 * Saves a change to an AniList entry: `keep` writes it to the queue, then it
 * is sent from there, so closing the app mid-request never loses it.
 * @see https://developer.android.com/topic/architecture/data-layer/offline-first#lazy-writes
 */
export async function saveEntry(
  mediaId: number,
  keep: () => Kept | undefined,
  /** Keeps a change AniList refuses, to retry in Activity. */
  { keepRefused = false } = {},
): Promise<Sent & { kept?: Kept }> {
  const waiting = pendingEntries$[mediaId].peek();
  // Another save's first send counts as fresh too: both end together
  const fresh = !waiting || !!saving$[mediaId].peek();
  const canSend =
    network$.online.peek() &&
    !!session$.token.peek() &&
    Date.now() >= heldUntil();
  // Read before `keep` shows the change: the send compares with it
  const entryId = waiting ? undefined : cachedEntry(cache, mediaId)?.id;
  const remote = entryId == null ? undefined : cachedTracking(cache, entryId);

  let kept: Kept | undefined;
  // One update, so no mark sees the change before it is on its way
  batch(() => {
    kept = keep();
    if (kept && fresh && canSend) saving$[mediaId].set(true);
  });
  if (!kept || !canSend) {
    succeeded();
    return kept ? { state: "kept", error: undefined, kept } : { state: "sent" };
  }

  try {
    const sent = await sendEntry(mediaId, send, remote);
    if (sent.state === "kept") holdAfter(sent.error);
    if (sent.state !== "refused") succeeded();
    else {
      failed();
      const left = pendingEntries$[mediaId].peek();
      // Read meanwhile and refused with this one: the reader keeps its own
      const read = (left?.progress ?? 0) > (left?.before?.progress ?? 0);
      if (fresh && !keepRefused && !read) discardPending(mediaId);
    }
    return { ...sent, kept };
  } finally {
    saving$[mediaId].delete();
  }
}

/**
 * Takes back what the reader saved, `kept` when it had to wait; false when
 * AniList refuses that.
 */
export async function undoReading(
  mediaId: number,
  { listed, before, after }: ReadingSave,
  kept?: Kept,
) {
  await sendOf(mediaId);
  if (kept && pendingEntries$[mediaId].peek()) {
    undoKept(mediaId, kept);
    return true;
  }
  const entry = cachedEntry(cache, mediaId);
  // Removed since, or read further on another device: not this save's to undo
  if (!entry || (listed && entry.progress !== after.progress)) return true;
  const { state } = await saveEntry(mediaId, () =>
    listed
      ? queueEdit(mediaId, entry.id, after, before)
      : queueRemoval(mediaId, entry.id),
  );
  return state !== "refused";
}
