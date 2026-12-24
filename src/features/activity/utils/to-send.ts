import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { type MangaKey, parseMangaKey } from "@/features/manga/utils/manga-key";
import { trackers } from "@/features/trackers/registry";
import { accountOf } from "@/features/trackers/state/account";
import { sendsOf } from "@/features/trackers/state/sends";
import type { Tracker } from "@/features/trackers/tracker";
import { network$ } from "@/state/network";

/** What a row of the To send sections is; no `tracker` is AniList's. */
export function sendItem(id: string): {
  key: MangaKey | null;
  tracker?: Tracker;
} {
  // A tracker's save is `<tracker>/<key>`; a key has no slash.
  const [site, key] = id.split("/");
  const tracker = key ? trackers.find((t) => t.id === site) : undefined;
  return { key: parseMangaKey(tracker ? key : id), tracker };
}

/** Saves for the trackers; without a sign-in there none can go out. */
const trackerIds = (failed: boolean) =>
  trackers.flatMap(({ id }) => {
    const signedOut = !accountOf(id).token.get();
    return Object.entries(sendsOf(id).get())
      .filter(([, send]) => (signedOut || !!send.error) === failed)
      .map(([key]) => `${id}/${key}`);
  });

const ids = (failed: boolean) =>
  [
    ...Object.entries(pendingEntries$.get())
      .filter(([, pending]) => !!pending.error === failed)
      .map(([id]) => id),
    ...trackerIds(failed),
  ].join();

/** The changes still to be sent, joined. */
export const waitingIds = () => ids(false);

/** The changes a site turned down, joined. */
export const unsentIds = () => ids(true);

/** Every change a sign-out drops: waiting and not sent. */
export const pendingCount = () =>
  trackers.reduce(
    (count, { id }) => count + Object.keys(sendsOf(id).get()).length,
    Object.keys(pendingEntries$.get()).length,
  );

/**
 * The changes that count on a badge. A tracker's waits a few seconds after
 * every save: online, only one that can't go out counts.
 */
export const stuckCount = () =>
  network$.online.get()
    ? Object.keys(pendingEntries$.get()).length + trackerIds(true).length
    : pendingCount();
