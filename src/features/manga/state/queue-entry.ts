import { cache } from "@/graphql/client";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { cachedFields, fileEdited, fileRemoved } from "../utils/file-entry";
import { type TrackingForm, toPendingEdits } from "../utils/tracking-form";
import {
  type CachedFields,
  effectiveProgress,
  type Kept,
  keepEdits,
  keepPending,
  keepRemoval,
  type PendingEdits,
  pendingEntries$,
  restorePending,
} from "./pending-entries";

/**
 * One added offline has no entry to write to: the sheet keeps its form until
 * sent. `current`: the form now, for a change that failed after newer ones.
 */
export function queueEdit(
  mediaId: number,
  entryId: number | undefined,
  before: TrackingForm,
  after: TrackingForm,
  current = after,
): Kept | undefined {
  const edits = toPendingEdits(before, after, current);
  if (!Object.keys(edits).length) return;
  // Read before the write below, so the first edit keeps what AniList had
  const kept = keepEdits(
    mediaId,
    entryId,
    edits,
    entryId == null ? undefined : cachedFields(cache, entryId),
  );
  if (entryId != null)
    fileEdited(cache, session$.user.peek()?.id, mediaId, entryId, edits);
  return kept;
}

/**
 * Shown only once its save answers: shown at once, the whole batch left the
 * list while the toast still counted.
 */
export function queueBatchEdit(
  mediaId: number,
  entryId: number,
  edits: PendingEdits,
  rules = false,
): Kept {
  return keepEdits(
    mediaId,
    entryId,
    edits,
    cachedFields(cache, entryId),
    rules,
  );
}

/** Writes the progress the entry now shows over `before`, AniList's. */
function showProgress(mediaId: number, before: CachedFields | undefined) {
  if (!before) return;
  fileEdited(cache, session$.user.peek()?.id, mediaId, before.entryId, {
    progress: effectiveProgress(before.progress, mediaId),
  });
}

export function queueProgress(
  mediaId: number,
  entryId: number | undefined,
  next: { progress: number; status?: MediaListStatus },
): Kept {
  const kept = keepPending(
    mediaId,
    next,
    entryId == null ? undefined : cachedFields(cache, entryId),
  );
  showProgress(mediaId, kept.kept.before);
  return kept;
}

export function undoKept(mediaId: number, kept: Kept) {
  if (restorePending(mediaId, kept)) showProgress(mediaId, kept.kept.before);
}

/**
 * Keeps a removal made offline; the entry stays cached to put back. A batch's
 * (`show` false) leaves the lists until its delete answers.
 */
export function queueRemoval(mediaId: number, entryId: number, show = true) {
  keepRemoval(mediaId, entryId, cachedFields(cache, entryId));
  if (show) fileRemoved(cache, session$.user.peek()?.id, mediaId, entryId);
}

export function discardPending(mediaId: number) {
  const before = pendingEntries$[mediaId].peek()?.before;
  if (before) {
    const { entryId, ...fields } = before;
    fileEdited(cache, session$.user.peek()?.id, mediaId, entryId, fields);
  }
  pendingEntries$[mediaId].delete();
}
