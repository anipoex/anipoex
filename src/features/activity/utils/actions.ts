import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { discardPending as discardAnilist } from "@/features/manga/state/queue-entry";
import { sendPending } from "@/features/manga/state/send-pending";
import { anilistIdOf } from "@/features/manga/utils/manga-key";
import { retrySend } from "@/features/trackers/state/send";
import { discardSend } from "@/features/trackers/state/sends";
import { sendItem } from "./to-send";

/** Drops one row's change; one waiting for the other site stays. */
export function discardPending(id: string) {
  const { key, tracker } = sendItem(id);
  if (!key) return;
  if (tracker) return discardSend(tracker.id, key);
  const mediaId = anilistIdOf(key);
  if (mediaId != null) discardAnilist(mediaId);
}

export function retryUnsent(id: string) {
  const { key, tracker } = sendItem(id);
  if (!key) return;
  if (tracker) return void retrySend(tracker.id, key);
  pendingEntries$[key].error.delete();
  void sendPending();
}
