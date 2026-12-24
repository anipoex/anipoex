import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { ObservablePersist } from "@/state/observable-persist";
import { linkOf } from "../../state/links";
import { mangaupdatesAccount$ } from "./account";

/** A save to send to MangaUpdates: what changed; its values are read later. */
export interface Send {
  at: number;
  /** The series linked then: a deleted manga no longer says which. */
  series: string;
  /** The user lowered the progress, so MangaUpdates' may go down too. */
  lower?: true;
  score?: true;
  remove?: true;
  /** New to the user's list here: data MangaUpdates has already isn't replaced. */
  added?: true;
  /** A deleted manga's, which nothing here can name any more. */
  title?: string;
  /** Why MangaUpdates refused it; waits for Retry. */
  error?: string;
}

/** Saves waiting to be sent, by manga. Device-only. */
export const sends$ = observable<Record<string, Send>>({});

syncObservable(sends$, {
  persist: { name: "mangaupdates-sends", plugin: ObservablePersist },
});

/** The `sent$` of a manga whose `added` save the user discarded. */
const UNSETTLED = 0;

/** When each manga's last save reached MangaUpdates. Device-only. */
export const sent$ = observable<Record<string, number>>({});

syncObservable(sent$, {
  persist: { name: "mangaupdates-sent", plugin: ObservablePersist },
});

/** The list data a save changes, as either side of it. */
interface Tracking {
  status?: unknown;
  progress?: number | null;
  score?: number | null;
}

/** Whether a save of this manga goes to MangaUpdates from here. Tracked. */
export const isSent = (key: MangaKey) =>
  !!mangaupdatesAccount$.user.get() && !!linkOf(key, "mangaupdates");

/** What MangaUpdates holds of it was never compared with this one. Tracked. */
const isUnsettled = (key: MangaKey) =>
  !!sends$[key].added.get() || sent$[key].get() === UNSETTLED;

/** Whether removing this manga takes it off the MangaUpdates list. Tracked. */
export const removesSent = (key: MangaKey) => isSent(key) && !isUnsettled(key);

/** Added to a removal's question when `removesSent`. */
export const REMOVAL_NOTE =
  "It also leaves your MangaUpdates list; your rating there stays.";

export function queueSend(
  key: MangaKey,
  change: Pick<Send, "lower" | "score" | "remove" | "added" | "title">,
  series = linkOf(key, "mangaupdates"),
) {
  if (!series || !mangaupdatesAccount$.user.peek()) return;
  const prev = sends$[key].peek();
  // Never sent, so what MangaUpdates holds of it isn't ours to remove.
  const unsettled = isUnsettled(key);
  if (change.remove && unsettled) return discardSend(key);
  const next: Send = {
    // Always later than the stored one: the send tells a change apart by it.
    at: Math.max(Date.now(), (prev?.at ?? 0) + 1),
    series,
  };
  // Added back after a removal: it starts from what it has now.
  if (change.lower || prev?.lower || prev?.remove) next.lower = true;
  if (change.score || prev?.score) next.score = true;
  if (change.remove) {
    next.remove = true;
    if (change.title) next.title = change.title;
  } else if (unsettled || (!prev && change.added)) next.added = true;
  sends$[key].set(next);
}

/** Queues a save that landed, unless nothing MangaUpdates keeps changed. */
export function noteSave(
  key: MangaKey,
  before: Tracking | null | undefined,
  after: Tracking | null | undefined,
) {
  if (!after?.status) {
    if (before?.status) queueSend(key, { remove: true });
    return;
  }
  const from = before?.progress ?? 0;
  const to = after.progress ?? 0;
  const score = (after.score ?? 0) !== (before?.score ?? 0);
  if (before?.status === after.status && from === to && !score) return;
  queueSend(key, {
    ...(to < from && { lower: true }),
    ...(score && { score: true }),
    ...(!before?.status && { added: true }),
  });
}

/** Drops a waiting save; an unsettled one stays so, and the next asks again. */
export function discardSend(key: MangaKey) {
  if (sends$[key].added.peek()) sent$[key].set(UNSETTLED);
  sends$[key].delete();
}

/** Forgets what was sent and what waits, for a new link or account. */
export function forgetSends(key?: MangaKey) {
  if (key) {
    sends$[key].delete();
    sent$[key].delete();
  } else {
    sends$.set({});
    sent$.set({});
  }
}

/** Takes a waiting save along when its manga moves to another key. */
export function moveSend({ from, to }: { from: MangaKey; to: MangaKey }) {
  const sentAt = sent$[from].peek();
  if (sentAt !== undefined) {
    sent$[to].set(sentAt);
    sent$[from].delete();
  }
  const send = sends$[from].peek();
  if (!send) return;
  sends$[to].set({ ...send });
  sends$[from].delete();
}
