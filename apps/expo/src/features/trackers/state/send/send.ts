import { AppState } from "react-native";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { MangaDetailDocument } from "@/features/manga/graphql/manga-detail.generated";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { cachedEntry, cachedFields } from "@/features/manga/utils/file-entry";
import {
  anilistIdOf,
  keyParts,
  type MangaKey,
} from "@/features/manga/utils/manga-key";
import { cache, cacheRestored, client } from "@/graphql/client";
import { MediaListStatus } from "@/graphql/types.generated";
import { isTransient } from "@/graphql/utils";
import { network$, onReconnect } from "@/state/network";
import { session$ } from "@/state/session";
import { finishOffScreen } from "@/utils/background-time";
import { debouncer } from "@/utils/debouncer";
import { canReach, trackerOf, trackers } from "../../registry";
import type { Tracker, TrackerId } from "../../tracker";
import {
  TrackerAuthError,
  TrackerBusyError,
  TrackerError,
} from "../../utils/request";
import { differs } from "../../utils/row-state";
import { toSiteScore } from "../../utils/score";
import { accountOf } from "../account";
import { linkOf } from "../links";
import { perTracker } from "../per-tracker";
import { queueSend, type Send, sendingOf, sendsOf, sentOf } from "../sends";

/** MangaUpdates' own delay between two updates, so a run of saves is one. */
const DEBOUNCE_MS = 5_000;
const RETRY_MS = 60_000;

interface Values {
  status: MediaListStatus;
  progress: number;
  /** In the site's scale; undefined while the score format is unknown. */
  rating?: number;
}

const isStatus = (value: unknown): value is MediaListStatus =>
  Object.values<unknown>(MediaListStatus).includes(value);

async function anilistValues(
  tracker: Tracker,
  mediaId: number,
): Promise<Values | undefined> {
  let entry = cachedEntry(cache, mediaId);
  let score = entry && cachedFields(cache, entry.id)?.score;
  if (!entry || score === undefined) {
    const { data } = await client.query({
      query: MangaDetailDocument,
      variables: { id: mediaId },
      context: { silent: true },
    });
    entry = data?.Media?.mediaListEntry ?? undefined;
    score = entry && cachedFields(cache, entry.id)?.score;
  }
  if (!isStatus(entry?.status)) return undefined;
  const format = session$.user.peek()?.scoreFormat;
  return {
    status: entry.status,
    progress: entry.progress ?? 0,
    rating: format ? toSiteScore(tracker, score ?? 0, format) : undefined,
  };
}

/** The manga's list data now; undefined when it's in no list. */
export async function valuesOf(
  tracker: Tracker,
  key: MangaKey,
): Promise<Values | undefined> {
  const mediaId = anilistIdOf(key);
  if (mediaId != null) return anilistValues(tracker, mediaId);
  const { source, id } = keyParts(key);
  const progress = localCatalog$.docs.peek()?.progress;
  const entry = progress?.manga[source === "local" ? id : key];
  if (!isStatus(entry?.status)) return undefined;
  return {
    status: entry.status,
    progress: entry.progress ?? 0,
    rating: tracker.toScore(entry.score ?? 0),
  };
}

/** Whether this device has it in a list; a removal never waits on AniList. */
async function isListed(tracker: Tracker, key: MangaKey) {
  const mediaId = anilistIdOf(key);
  if (mediaId != null) return !!cachedEntry(cache, mediaId)?.status;
  return !!(await valuesOf(tracker, key));
}

/** Resolves to false when it has to wait for something else first. */
async function sendOne(
  tracker: Tracker,
  key: MangaKey,
  send: Send,
  token: string,
) {
  const [sends$, sent$] = [sendsOf(tracker.id), sentOf(tracker.id)];
  // The account can change while a request is out: nothing more is written.
  const signedOut = () => accountOf(tracker.id).token.peek() !== token;
  if (send.remove) {
    // Moved, or added back elsewhere, it can be in a list with no save here.
    if (
      linkOf(key, tracker.id) === send.series &&
      (await isListed(tracker, key))
    )
      return !pendingEntries$[key].peek();
    const theirs = await tracker.read(token, send.series);
    // Added back during the read, it is a save now.
    if (signedOut() || !sends$[key].remove.peek()) return false;
    if (theirs) await tracker.remove(token, send.series);
    sent$[key].delete();
    return true;
  }
  const series = linkOf(key, tracker.id);
  if (!series) return true;
  // Discarded, unlinked or linked elsewhere while a request was out.
  const dropped = () =>
    signedOut() || !sends$[key].peek() || linkOf(key, tracker.id) !== series;
  if (pendingEntries$[key].peek()) return false;
  const theirs = await tracker.read(token, series);
  const mine = await valuesOf(tracker, key);
  // What the cache shows then is a change AniList hasn't taken yet.
  if (dropped() || pendingEntries$[key].peek()) return false;
  if (!mine) return true;
  const status = tracker.statusFor(mine.status);
  if (
    send.added &&
    theirs &&
    (theirs.status !== status || theirs.chapter !== mine.progress)
  )
    throw new Error(differs(tracker.name));
  if (send.score && mine.rating === undefined) return false;
  // From here on what the site holds is this device's own write.
  if (send.added) {
    sends$[key].added.delete();
    sent$[key].delete();
  }
  await tracker.save(
    token,
    series,
    {
      status,
      chapter: send.lower
        ? mine.progress
        : Math.max(mine.progress, theirs?.chapter ?? 0),
    },
    theirs,
  );
  if (send.score && mine.rating !== undefined && !dropped())
    await tracker.saveScore(token, series, mine.rating).catch((error) => {
      // The token just worked: a 401 here is about rating, not the sign-in.
      if (error instanceof TrackerAuthError)
        throw new Error(`${tracker.name} refused the score`);
      throw error;
    });
  if (!dropped()) sent$[key].set(Date.now());
  return true;
}

/** Drops a refused token; the account stays, so its row can ask again. */
export function forgetToken(id: TrackerId, token: string) {
  const { token: token$ } = accountOf(id);
  if (token$.peek() === token) token$.set(undefined);
}

const isTemporary = (error: unknown) =>
  isTransient(error) ||
  error instanceof TrackerBusyError ||
  (error instanceof TrackerError && error.status >= 500);

async function sendAll(tracker: Tracker) {
  const sends$ = sendsOf(tracker.id);
  for (const key of Object.keys(sends$.peek()) as MangaKey[]) {
    const token = accountOf(tracker.id).token.peek();
    if (!token || !network$.online.peek()) return;
    const stored = sends$[key].peek();
    // A refused one waits for Retry, or it would fail again on every run.
    if (!stored || stored.error) continue;
    // Legend changes stored objects in place.
    const send = { ...stored };
    const sending$ = sendingOf(tracker.id)[key];
    sending$.set(true);
    try {
      const sent = await sendOne(tracker, key, send, token);
      // A save made meanwhile stays for the next run.
      if (sent && sends$[key].peek()?.at === send.at) sends$[key].delete();
    } catch (error) {
      if (error instanceof TrackerAuthError) {
        forgetToken(tracker.id, token);
        return;
      }
      if (isTemporary(error)) return retry.run();
      // Setting a child of a cleared one would bring it back as a ghost.
      if (sends$[key].peek()?.at === send.at)
        sends$[key].error.set(
          error instanceof Error ? error.message : String(error),
        );
    } finally {
      sending$.delete();
    }
  }
}

const runOf = perTracker(() => ({
  running: undefined as Promise<void> | undefined,
  again: false,
}));

/** Sends what waits, one at a time; a call during a run adds a pass to it. */
function sendTo(tracker: Tracker) {
  const run = runOf(tracker.id);
  run.again = true;
  run.running ??= (async () => {
    await cacheRestored;
    while (run.again) {
      run.again = false;
      await sendAll(tracker);
    }
  })().finally(() => {
    run.running = undefined;
  });
  return run.running;
}

/** Each tracker on its own, so a slow one holds back no other. */
export const sendSaves = () => Promise.all(trackers.map(sendTo));

/** Tries a refused save again. */
export function retrySend(id: TrackerId, key: MangaKey) {
  const send$ = sendsOf(id)[key];
  if (send$.peek()) send$.error.delete();
  return sendSaves();
}

/** Sends what changed elsewhere too, never a lower chapter: ours may be old. */
export async function sendNow(id: TrackerId, key: MangaKey) {
  const sending$ = sendingOf(id)[key];
  // From the tap: reading the values or another send can come first.
  sending$.set(true);
  try {
    const removing = sendsOf(id)[key].peek()?.remove;
    const mine = removing
      ? undefined
      : await valuesOf(trackerOf(id), key).catch(() => undefined);
    // No score here says nothing about the rating the user has there.
    if (mine) queueSend(id, key, mine.rating ? { score: true } : {});
    await retrySend(id, key);
  } finally {
    sending$.delete();
  }
}

const retry = debouncer<void>(() => void sendSaves(), RETRY_MS);
const later = debouncer<void>(() => void sendSaves(), DEBOUNCE_MS);

const reached = trackers.filter(canReach);

const hasSends = () =>
  reached.some(({ id }) => Object.keys(sendsOf(id).peek()).length);

if (reached.length) {
  void sendSaves();
  // A send steps aside while AniList hasn't taken the manga's last change.
  pendingEntries$.onChange(() => {
    if (hasSends()) later.run();
  });
  for (const { id } of reached) {
    sendsOf(id).onChange(() => later.run());
    accountOf(id).token.onChange(({ value }) => {
      if (value) later.run();
    });
  }
  onReconnect(() => void sendSaves());
  AppState.addEventListener("change", (state) => {
    if (state === "active") void sendSaves();
    else if (state === "background" && hasSends())
      void finishOffScreen("Send to trackers", sendSaves);
  });
}
