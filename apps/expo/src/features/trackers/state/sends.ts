import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { ObservablePersist } from "@/state/observable-persist";
import { trackers } from "../registry";
import type { TrackerId } from "../tracker";
import { accountOf } from "./account";
import { linkOf } from "./links";
import { perTracker } from "./per-tracker";

/** A save to send to a tracker: what changed; its values are read later. */
export interface Send {
  at: number;
  /** The series linked then: a deleted manga no longer says which. */
  series: string;
  /** The user lowered the progress, so the site's may go down too. */
  lower?: true;
  score?: true;
  remove?: true;
  /** New to the user's list here: data the site has already isn't replaced. */
  added?: true;
  /** A deleted manga's, which nothing here can name any more. */
  title?: string;
  /** Why the site refused it; waits for Retry. */
  error?: string;
}

/** A table by manga of one tracker. Device-only. */
const tableOf = <T>(name: string) =>
  perTracker((id) => {
    const table$ = observable<Record<string, T>>({});
    syncObservable(table$, {
      persist: { name: `${id}-${name}`, plugin: ObservablePersist },
    });
    return table$;
  });

/** Saves waiting to be sent to a tracker, by manga. */
export const sendsOf = tableOf<Send>("sends");

/** The `sentOf` of a manga whose `added` save the user discarded. */
const UNSETTLED = 0;

/** When each manga's last save reached a tracker. */
export const sentOf = tableOf<number>("sent");

/** The mangas whose send is out now, or was just asked for with Send now. */
export const sendingOf = perTracker(() => observable<Record<string, true>>({}));

/** The list data a save changes, as either side of it. */
interface Tracking {
  status?: unknown;
  progress?: number | null;
  score?: number | null;
}

/** The manga's series on each tracker it's linked to. Tracked. */
export const linksOf = (key: MangaKey) =>
  trackers.flatMap(({ id }) => {
    const series = linkOf(key, id);
    return series ? [{ id, series }] : [];
  });

const isSentTo = (id: TrackerId, key: MangaKey) =>
  !!accountOf(id).user.get() && !!linkOf(key, id);

/** Whether a save of this manga goes to a tracker from here. Tracked. */
export const isSent = (key: MangaKey) =>
  trackers.some(({ id }) => isSentTo(id, key));

/** What the site holds of it was never compared with this one. Tracked. */
const isUnsettled = (id: TrackerId, key: MangaKey) =>
  !!sendsOf(id)[key].added.get() || sentOf(id)[key].get() === UNSETTLED;

/** The names of the sites whose list a removal of `keys` changes. Tracked. */
export const leaves = (...keys: MangaKey[]) =>
  trackers
    .filter(({ id }) =>
      keys.some((key) => isSentTo(id, key) && !isUnsettled(id, key)),
    )
    .map(({ name }) => name)
    .join(" and ");

/** Added to a removal's question when the manga `leaves` those sites. */
export const removalNote = (names: string) =>
  `It also leaves your ${names} list; your rating there stays.`;

/** The mangas whose waiting removal takes `series` off the site's list. */
export const removalsOf = (id: TrackerId, series: string) =>
  Object.entries(sendsOf(id).peek()).flatMap(([key, send]) =>
    send.remove && send.series === series ? [key as MangaKey] : [],
  );

/** Queues a change of the manga for one tracker, when it's signed in to. */
export function queueSend(
  id: TrackerId,
  key: MangaKey,
  change: Pick<Send, "lower" | "score" | "remove" | "added" | "title">,
  series = linkOf(key, id),
) {
  if (!series || !accountOf(id).user.peek()) return;
  const send$ = sendsOf(id)[key];
  const prev = send$.peek();
  // Never sent, so what the site holds of it isn't ours to remove.
  const unsettled = isUnsettled(id, key);
  if (change.remove && unsettled) return discardSend(id, key);
  const next: Send = {
    // Always later than the stored one: the send tells a change apart by it.
    at: Math.max(Date.now(), (prev?.at ?? 0) + 1),
    series,
  };
  // Another manga's removal of it would take off what this one saves.
  const replaced = change.remove
    ? []
    : removalsOf(id, series).filter((other) => other !== key);
  for (const other of replaced) sendsOf(id)[other].delete();
  // What the site holds was that manga's, so nothing is left to compare.
  if (replaced.length) sentOf(id)[key].delete();
  // Added back after a removal: it starts from what it has now.
  const isBack = !!prev?.remove || replaced.length > 0;
  if (change.lower || prev?.lower || isBack) next.lower = true;
  if (change.score || prev?.score) next.score = true;
  if (change.remove) {
    next.remove = true;
    if (change.title) next.title = change.title;
  } else if (!isBack && (unsettled || (!prev && change.added)))
    next.added = true;
  send$.set(next);
}

/** Queues the same change for every tracker the manga is linked to. */
export function queueAll(
  key: MangaKey,
  change: Parameters<typeof queueSend>[2],
  links = linksOf(key),
) {
  for (const { id, series } of links) queueSend(id, key, change, series);
}

/** Queues a save that landed, unless nothing a tracker keeps changed. */
export function noteSave(
  key: MangaKey,
  before: Tracking | null | undefined,
  after: Tracking | null | undefined,
) {
  if (!after?.status) {
    if (before?.status) queueAll(key, { remove: true });
    return;
  }
  const from = before?.progress ?? 0;
  const to = after.progress ?? 0;
  const score = (after.score ?? 0) !== (before?.score ?? 0);
  if (before?.status === after.status && from === to && !score) return;
  queueAll(key, {
    ...(to < from && { lower: true }),
    ...(score && { score: true }),
    ...(!before?.status && { added: true }),
  });
}

/** Drops a waiting save; an unsettled one stays so, and the next asks again. */
export function discardSend(id: TrackerId, key: MangaKey) {
  if (sendsOf(id)[key].added.peek()) sentOf(id)[key].set(UNSETTLED);
  sendsOf(id)[key].delete();
}

/** Forgets what was sent and what waits, for a new link or account. */
export function forgetSends(id: TrackerId, key?: MangaKey) {
  if (key) {
    sendsOf(id)[key].delete();
    sentOf(id)[key].delete();
  } else {
    sendsOf(id).set({});
    sentOf(id).set({});
  }
}

/** Takes the waiting saves along when their manga moves to another key. */
export function moveSends({ from, to }: { from: MangaKey; to: MangaKey }) {
  for (const { id } of trackers) {
    const [sends$, sent$] = [sendsOf(id), sentOf(id)];
    const sentAt = sent$[from].peek();
    if (sentAt !== undefined) {
      sent$[to].set(sentAt);
      sent$[from].delete();
    }
    const send = sends$[from].peek();
    if (!send) continue;
    const linked = linkOf(to, id);
    // Under the new key, a save there would replace it and it'd never go.
    const isStray = (s: Send) => !!s.remove && s.series !== linked;
    if (isStray(send)) continue;
    const waiting = sends$[to].peek();
    const prior = waiting && { ...waiting };
    if (!send.remove || !prior || isStray(prior)) sends$[to].set({ ...send });
    if (prior && isStray(prior)) sends$[from].set(prior);
    else sends$[from].delete();
  }
}
