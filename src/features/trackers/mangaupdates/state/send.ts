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
import { linkOf } from "../../state/links";
import {
  TrackerAuthError,
  TrackerBusyError,
  TrackerError,
} from "../../utils/request";
import {
  listOf,
  readListed,
  removeListed,
  saveListed,
  saveRating,
  toRating,
} from "../list";
import { DIFFERS } from "../utils/row-state";
import { mangaupdatesAccount$ } from "./account";
import { queueSend, type Send, sends$, sent$ } from "./sends";
import { canReachMangaUpdates } from "./series";

/** MangaUpdates' own delay between two updates, so a run of saves is one. */
const DEBOUNCE_MS = 5_000;
const RETRY_MS = 60_000;

interface Values {
  status: MediaListStatus;
  progress: number;
  /** MangaUpdates' 0 to 10; undefined while the score format is unknown. */
  rating?: number;
}

const isStatus = (value: unknown): value is MediaListStatus =>
  Object.values<unknown>(MediaListStatus).includes(value);

async function anilistValues(mediaId: number): Promise<Values | undefined> {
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
    rating: format ? toRating(score ?? 0, format) : undefined,
  };
}

/** The manga's list data now; undefined when it's in no list. */
export async function valuesOf(key: MangaKey): Promise<Values | undefined> {
  const mediaId = anilistIdOf(key);
  if (mediaId != null) return anilistValues(mediaId);
  const { source, id } = keyParts(key);
  const progress = localCatalog$.docs.peek()?.progress;
  const entry = progress?.manga[source === "local" ? id : key];
  if (!isStatus(entry?.status)) return undefined;
  return {
    status: entry.status,
    progress: entry.progress ?? 0,
    rating: (entry.score ?? 0) / 10,
  };
}

/** Resolves to false when it has to wait for something else first. */
async function sendOne(key: MangaKey, send: Send, token: string) {
  // The account can change while a request is out: nothing more is written.
  const signedOut = () => mangaupdatesAccount$.token.peek() !== token;
  if (send.remove) {
    const theirs = await readListed(token, send.series);
    // Added back during the read, it is a save now.
    if (signedOut() || !sends$[key].remove.peek()) return false;
    if (theirs) await removeListed(token, send.series);
    sent$[key].delete();
    return true;
  }
  const series = linkOf(key, "mangaupdates");
  if (!series) return true;
  // Discarded, unlinked or linked elsewhere while a request was out.
  const dropped = () =>
    signedOut() ||
    !sends$[key].peek() ||
    linkOf(key, "mangaupdates") !== series;
  const theirs = await readListed(token, series);
  const mine = await valuesOf(key);
  // What the cache shows then is a change AniList hasn't taken yet.
  if (dropped() || pendingEntries$[key].peek()) return false;
  if (!mine) return true;
  const list = listOf(mine.status);
  if (
    send.added &&
    theirs &&
    (theirs.list !== list || theirs.chapter !== mine.progress)
  )
    throw new Error(DIFFERS);
  if (send.score && mine.rating === undefined) return false;
  // From here on what MangaUpdates holds is this device's own write.
  if (send.added) {
    sends$[key].added.delete();
    sent$[key].delete();
  }
  await saveListed(
    token,
    series,
    {
      list,
      chapter: send.lower
        ? mine.progress
        : Math.max(mine.progress, theirs?.chapter ?? 0),
    },
    theirs,
  );
  if (send.score && mine.rating !== undefined && !dropped())
    await saveRating(token, series, mine.rating).catch((error) => {
      // The token just worked: a 401 here is about rating, not the sign-in.
      if (error instanceof TrackerAuthError)
        throw new Error("MangaUpdates refused the score");
      throw error;
    });
  if (!dropped()) sent$[key].set(Date.now());
  return true;
}

/** Drops a refused token; the account stays, so its row can ask again. */
export function forgetToken(token: string) {
  if (mangaupdatesAccount$.token.peek() === token)
    mangaupdatesAccount$.token.set(undefined);
}

const isTemporary = (error: unknown) =>
  isTransient(error) ||
  error instanceof TrackerBusyError ||
  (error instanceof TrackerError && error.status >= 500);

async function sendAll() {
  for (const key of Object.keys(sends$.peek()) as MangaKey[]) {
    const token = mangaupdatesAccount$.token.peek();
    if (!token || !network$.online.peek()) return;
    const stored = sends$[key].peek();
    // A refused one waits for Retry, or it would fail again on every run.
    if (!stored || stored.error) continue;
    // Legend changes stored objects in place.
    const send = { ...stored };
    try {
      const sent = await sendOne(key, send, token);
      // A save made meanwhile stays for the next run.
      if (sent && sends$[key].peek()?.at === send.at) sends$[key].delete();
    } catch (error) {
      if (error instanceof TrackerAuthError) {
        forgetToken(token);
        return;
      }
      if (isTemporary(error)) return retry.run();
      // Setting a child of a cleared one would bring it back as a ghost.
      if (sends$[key].peek()?.at === send.at)
        sends$[key].error.set(
          error instanceof Error ? error.message : String(error),
        );
    }
  }
}

let running: Promise<void> | undefined;
let again = false;

/** Sends what waits, one at a time; a call during a run adds a pass to it. */
export function sendSaves(): Promise<void> {
  again = true;
  running ??= (async () => {
    await cacheRestored;
    while (again) {
      again = false;
      await sendAll();
    }
  })().finally(() => {
    running = undefined;
  });
  return running;
}

/** Tries a refused save again. */
export function retrySend(key: MangaKey) {
  if (sends$[key].peek()) sends$[key].error.delete();
  return sendSaves();
}

/** Sends what changed elsewhere too, never a lower chapter: ours may be old. */
export async function sendNow(key: MangaKey) {
  const removing = sends$[key].peek()?.remove;
  const mine = removing
    ? undefined
    : await valuesOf(key).catch(() => undefined);
  // No score here says nothing about the rating the user has there.
  if (mine) queueSend(key, mine.rating ? { score: true } : {});
  return retrySend(key);
}

const retry = debouncer<void>(() => void sendSaves(), RETRY_MS);
const later = debouncer<void>(() => void sendSaves(), DEBOUNCE_MS);

if (canReachMangaUpdates) {
  void sendSaves();
  sends$.onChange(() => later.run());
  mangaupdatesAccount$.token.onChange(({ value }) => {
    if (value) later.run();
  });
  onReconnect(() => void sendSaves());
  AppState.addEventListener("change", (state) => {
    if (state === "active") void sendSaves();
    else if (state === "background" && Object.keys(sends$.peek()).length)
      void finishOffScreen("Send to MangaUpdates", sendSaves);
  });
}
