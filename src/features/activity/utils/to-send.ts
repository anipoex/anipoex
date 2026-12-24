import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { type MangaKey, parseMangaKey } from "@/features/manga/utils/manga-key";
import { mangaupdatesAccount$ } from "@/features/trackers/mangaupdates/state/account";
import { sends$ } from "@/features/trackers/mangaupdates/state/sends";
import { network$ } from "@/state/network";

/** Before a manga's key, in the id of a save that goes to MangaUpdates. */
const MANGAUPDATES = "mangaupdates/";

/** What a row of the To send sections is: a manga, and where it's sent. */
export function sendItem(id: string): {
  key: MangaKey | null;
  mangaupdates: boolean;
} {
  const mangaupdates = id.startsWith(MANGAUPDATES);
  return {
    key: parseMangaKey(mangaupdates ? id.slice(MANGAUPDATES.length) : id),
    mangaupdates,
  };
}

/** Saves for MangaUpdates; without a sign-in there none can go out. */
function mangaupdatesIds(failed: boolean) {
  const signedOut = !mangaupdatesAccount$.token.get();
  return Object.entries(sends$.get())
    .filter(([, send]) => (signedOut || !!send.error) === failed)
    .map(([key]) => MANGAUPDATES + key);
}

const ids = (failed: boolean) =>
  [
    ...Object.entries(pendingEntries$.get())
      .filter(([, pending]) => !!pending.error === failed)
      .map(([id]) => id),
    ...mangaupdatesIds(failed),
  ].join();

/** The changes still to be sent, joined. */
export const waitingIds = () => ids(false);

/** The changes a site turned down, joined. */
export const unsentIds = () => ids(true);

/** Every change a sign-out drops: waiting and not sent. */
export const pendingCount = () =>
  Object.keys(pendingEntries$.get()).length + Object.keys(sends$.get()).length;

/**
 * The changes that count on a badge. A MangaUpdates one waits a few seconds
 * after every save: online, only one that can't go out counts.
 */
export const stuckCount = () =>
  network$.online.get()
    ? Object.keys(pendingEntries$.get()).length + mangaupdatesIds(true).length
    : pendingCount();
