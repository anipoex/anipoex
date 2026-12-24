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
  /** Why MangaUpdates refused it; waits for Retry. */
  error?: string;
}

/** The `error` of an `added` one that waits for the user to pick a side. */
export const DIFFERS = "Already on your MangaUpdates list with other values";

/** Saves waiting to be sent, by manga. Device-only. */
export const sends$ = observable<Record<string, Send>>({});

syncObservable(sends$, {
  persist: { name: "mangaupdates-sends", plugin: ObservablePersist },
});

/** The list data a save changes, as either side of it. */
interface Tracking {
  status?: unknown;
  progress?: number | null;
  score?: number | null;
}

/** Whether a save of this manga goes to MangaUpdates from this device. */
export const isSent = (key: MangaKey) =>
  !!mangaupdatesAccount$.user.peek() && !!linkOf(key, "mangaupdates");

export function queueSend(
  key: MangaKey,
  change: Pick<Send, "lower" | "score" | "remove" | "added">,
  series = linkOf(key, "mangaupdates"),
) {
  if (!series || !mangaupdatesAccount$.user.peek()) return;
  const prev = sends$[key].peek();
  // Never sent, so what MangaUpdates holds of it isn't ours to remove.
  if (change.remove && prev?.added) {
    sends$[key].delete();
    return;
  }
  const next: Send = {
    // Always later than the stored one: the send tells a change apart by it.
    at: Math.max(Date.now(), (prev?.at ?? 0) + 1),
    series,
  };
  // Added back after a removal: it starts from what it has now.
  if (change.lower || prev?.lower || prev?.remove) next.lower = true;
  if (change.score || prev?.score) next.score = true;
  if (change.remove) next.remove = true;
  else if (prev ? prev.added : change.added) next.added = true;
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

/** Takes a waiting save along when its manga moves to another key. */
export function moveSend({ from, to }: { from: MangaKey; to: MangaKey }) {
  const send = sends$[from].peek();
  if (!send) return;
  sends$[to].set({ ...send });
  sends$[from].delete();
}
