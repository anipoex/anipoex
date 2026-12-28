import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import {
  type FuzzyDateInput,
  MediaListStatus,
} from "@/graphql/types.generated";
import { isTransient } from "@/graphql/utils";
import { ObservablePersist } from "@/state/observable-persist";
import { toFuzzyDate } from "../utils/fuzzy-date";
import { anilistIdOf, parseMangaKey } from "../utils/manga-key";
import type { PartialEntry, SaveVariables } from "../utils/tracking-form";

/** Fields edited by hand; dates as AniList takes them, so they persist. */
export type PendingEdits = Partial<Omit<SaveVariables, "id" | "mediaId">>;

/** What the cache showed before the first queued change, to put it back. */
export interface CachedFields {
  entryId: number;
  status: MediaListStatus | null;
  progress: number | null;
  score: number | null;
  startedAt: FuzzyDateInput | null;
  completedAt: FuzzyDateInput | null;
  /** Missing on a change kept before custom lists. */
  customLists?: string[];
}

export interface PendingEntry {
  /** The reader's progress, sent with the tracking rules. */
  progress?: number;
  /** Came with the reader's progress; not sent, the rules set it. */
  status?: MediaListStatus;
  edits?: PendingEdits;
  /**
   * The status in `edits` came from a batch: its tracking rules (Completed's
   * progress and dates) run when sent, over AniList's entry then.
   */
  rules?: true;
  remove?: true;
  /** The AniList entry changed; none for one added offline. */
  entryId?: number;
  before?: CachedFields;
  at: number;
  error?: string;
}

/**
 * Changes to AniList entries, by AniList media id, until AniList has them.
 * Device-only.
 */
export const pendingEntries$ = observable<Record<string, PendingEntry>>({});

syncObservable(pendingEntries$, {
  // The table's old name, so the progress kept before the rename still loads
  persist: { name: "pending-progress", plugin: ObservablePersist },
});

/**
 * Saves whose first send is out, by media id: on their way, so no mark calls
 * them waiting yet. Session only.
 */
export const saving$ = observable<Record<string, true>>({});

/** Whether a change waits for a later send, or for Retry. Tracked. */
export const isWaiting = (key: string | number) =>
  !!pendingEntries$[key].at.get() && !saving$[key].get();

/** The keys of the changes that wait. Tracked. */
export const waitingKeys = () =>
  Object.keys(pendingEntries$.get()).filter((key) => !saving$[key].get());

/** The AniList id a table key names; null for junk read back from storage. */
export function pendingMediaId(key: string) {
  const parsed = parseMangaKey(key);
  return parsed && anilistIdOf(parsed);
}

/** An add waiting to be sent: no entry yet, not a removal. Tracked. */
export function queuedAdd(id: number) {
  const pending = pendingEntries$[id].get();
  return !!pending && !pending.remove && !pending.entryId;
}

export interface Kept {
  previous?: PendingEntry;
  kept: PendingEntry;
}

function keep(
  mediaId: number,
  change: (previous: PendingEntry | undefined) => Omit<PendingEntry, "at">,
): Kept {
  const stored = pendingEntries$[mediaId].peek();
  // Legend changes stored objects in place: copy both before and after the set
  const previous = stored && { ...stored };
  // Always later than the stored one: the flush tells a change apart by `at`
  const at = Math.max(Date.now(), (previous?.at ?? 0) + 1);
  const kept: PendingEntry = { ...change(previous), at };
  delete kept.error;
  pendingEntries$[mediaId].set(kept);
  return { previous, kept: { ...kept } };
}

/** The reader's progress never lowers the kept one, nor one set by hand. */
export function keepPending(
  mediaId: number,
  next: { progress: number; status?: MediaListStatus },
  before?: CachedFields,
): Kept {
  return keep(mediaId, (previous) => {
    const kept = { ...previous };
    const first = previous?.before ?? before;
    if (first) kept.before = first;
    const edits = previous?.edits;
    // An add whose entry was created elsewhere since: no longer an add
    if (edits && before && !previous.before) kept.entryId = before.entryId;
    if (edits?.progress !== undefined) {
      if (edits.progress < next.progress)
        kept.edits = { ...edits, progress: next.progress };
    } else if (next.progress >= (previous?.progress ?? 0)) {
      kept.progress = next.progress;
      kept.status = next.status;
    }
    // Reading it means it stays listed
    delete kept.remove;
    return kept;
  });
}

/** What AniList gives an entry added afresh, under the fields set by hand. */
const FRESH: PendingEdits = {
  progress: 0,
  score: 0,
  startedAt: toFuzzyDate(undefined),
  completedAt: toFuzzyDate(undefined),
};

/** After a removal it's added afresh: the old entry's fields don't carry over. */
export function keepEdits(
  mediaId: number,
  entryId: number | undefined,
  edits: PendingEdits,
  before?: CachedFields,
  rules = false,
): Kept {
  return keep(mediaId, (previous) => {
    const kept: Omit<PendingEntry, "at"> = {
      ...previous,
      edits: previous?.remove
        ? { ...FRESH, ...edits }
        : { ...previous?.edits, ...edits },
      // The removal can land first: with its id, the send would take the entry
      // for one deleted elsewhere and drop these edits
      entryId: previous?.remove ? undefined : (entryId ?? previous?.entryId),
      before: previous?.before ?? before,
    };
    delete kept.remove;
    if (edits.progress !== undefined) delete kept.progress;
    // A status set by hand brings its own rules; a later edit keeps the batch's
    if (rules) kept.rules = true;
    else if (edits.status !== undefined) delete kept.rules;
    // Added offline: the send creates it only with a status, and AniList's
    // default for one saved without is Reading
    if (kept.entryId === undefined && !kept.edits?.status)
      kept.edits = { ...kept.edits, status: MediaListStatus.Current };
    return kept;
  });
}

/** Removes the entry from the list: what was queued for it no longer counts. */
export function keepRemoval(
  mediaId: number,
  entryId: number,
  before?: CachedFields,
): Kept {
  return keep(mediaId, (previous) => ({
    remove: true,
    entryId,
    before: previous?.before ?? before,
  }));
}

/**
 * Puts back what a keep replaced, only while the entry is still the one it
 * wrote, refused or not: one sent, changed or discarded since is left alone.
 */
export function restorePending(mediaId: number, { previous, kept }: Kept) {
  const now = pendingEntries$[mediaId].peek();
  if (
    !now ||
    now.at !== kept.at ||
    now.progress !== kept.progress ||
    now.status !== kept.status
  )
    return false;
  if (previous) pendingEntries$[mediaId].set(previous);
  else pendingEntries$[mediaId].delete();
  return true;
}

export function effectiveProgress(
  remote: number | null | undefined,
  mediaId: number,
): number {
  const pending = pendingEntries$[mediaId].get();
  if (pending?.remove) return 0;
  return (
    pending?.edits?.progress ?? Math.max(remote ?? 0, pending?.progress ?? 0)
  );
}

/** What AniList holds of an entry, null when none; undefined: not known. */
export type Remote = (PartialEntry & { id: number }) | null | undefined;

/** Sends one change over `remote`, asked for when not known, and says what's left. */
type SendOne = (
  mediaId: number,
  pending: PendingEntry,
  remote: Remote,
) => Promise<Remote>;

/** `kept` waits for a later send, for `error`; `refused` keeps the error. */
export type Sent =
  | { state: "sent" }
  | { state: "kept"; error: unknown }
  | { state: "refused" };

const inFlight = new Map<number, Promise<Sent>>();

/** The entry's send that is out now, if any. */
export const sendOf = (mediaId: number) => inFlight.get(mediaId);

/**
 * Sends the entry's change, one request at a time per entry: a call during a
 * send shares it, and what changed meanwhile goes out right after.
 */
export function sendEntry(
  mediaId: number,
  send: SendOne,
  remote?: Remote,
): Promise<Sent> {
  const running = inFlight.get(mediaId);
  if (running) return running;
  const next = drain(mediaId, send, remote);
  inFlight.set(mediaId, next);
  return next;
}

async function drain(
  mediaId: number,
  send: SendOne,
  remote: Remote,
): Promise<Sent> {
  // So `inFlight` holds this run before it can end
  await null;
  try {
    for (;;) {
      const stored = pendingEntries$[mediaId].peek();
      if (!stored) return { state: "sent" };
      const { at } = stored;
      try {
        remote = await send(mediaId, { ...stored }, remote);
      } catch (error) {
        if (isTransient(error)) return { state: "kept", error };
        const now = pendingEntries$[mediaId].peek();
        // Setting a child of a cleared entry would bring it back as a ghost
        if (!now) return { state: "refused" };
        if (now.at === at) {
          pendingEntries$[mediaId].error.set(
            error instanceof Error ? error.message : String(error),
          );
          return { state: "refused" };
        }
        remote = undefined;
        continue;
      }
      if (pendingEntries$[mediaId].peek()?.at === at)
        pendingEntries$[mediaId].delete();
    }
  } finally {
    // Not in a `then`: a change made before it ran would join a finished send
    inFlight.delete(mediaId);
  }
}

let running: Promise<unknown> | undefined;

/**
 * Sends what the remote doesn't have yet; a second call during a run shares
 * it. Resolves to the error that stopped it, one a later send can get past.
 */
export function flushPending(
  remoteOf: (mediaId: number) => number | undefined,
  send: SendOne,
): Promise<unknown> {
  running ??= run(remoteOf, send).finally(() => {
    running = undefined;
  });
  return running;
}

async function run(
  remoteOf: (mediaId: number) => number | undefined,
  send: SendOne,
) {
  for (const key of Object.keys(pendingEntries$.peek())) {
    const mediaId = pendingMediaId(key);
    if (mediaId == null) continue;
    // Read afresh: a sign-out during the run clears what's left of it
    const pending = pendingEntries$[mediaId].peek();
    if (!pending) continue;
    const remote = remoteOf(mediaId);
    // Only the reader's progress can be judged from the cache alone, and only
    // while the cache holds AniList's: with `before`, it shows the kept one
    if (
      remote !== undefined &&
      !pending.before &&
      pending.progress !== undefined &&
      !pending.edits &&
      !pending.remove &&
      remote >= pending.progress
    ) {
      pendingEntries$[mediaId].delete();
      continue;
    }
    // A failed one waits for Retry, or it would fail again on every flush
    if (pending.error) continue;
    const sent = await sendEntry(mediaId, send);
    if (sent.state === "kept") return sent.error;
  }
}
