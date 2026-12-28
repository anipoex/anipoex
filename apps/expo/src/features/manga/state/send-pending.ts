import { observable } from "@legendapp/state";
import { AppState } from "react-native";
import { noteSave } from "@/features/trackers/state/sends";
import { cache, cacheRestored, client, onAnswered } from "@/graphql/client";
import { endHold, heldUntil, holdFor, rateLimitWait } from "@/graphql/utils";
import { network$, onReconnect } from "@/state/network";
import { session$ } from "@/state/session";
import { finishOffScreen } from "@/utils/background-time";
import { debouncer } from "@/utils/debouncer";
import { MangaDetailDocument } from "../graphql/manga-detail.generated";
import { MangaListCountsDocument } from "../graphql/manga-list.generated";
import {
  DeleteMangaTrackingDocument,
  SaveMangaTrackingDocument,
} from "../graphql/manga-tracking.generated";
import {
  cachedEntry,
  cachedMedia,
  fileDeleted,
  fileSaved,
  refileEntry,
} from "../utils/file-entry";
import { mangaKey } from "../utils/manga-key";
import { pendingWrite } from "../utils/pending-write";
import { REMOVE_ERROR, SAVE_ERROR } from "../utils/save-tracking";
import { accountNames } from "../utils/to-counts";
import {
  flushPending,
  type PendingEntry,
  type Remote,
  saving$,
} from "./pending-entries";
import { rebasePending, showPending } from "./queue-entry";

const contextOf = (mediaId: number, { remove }: PendingEntry) => ({
  queueOffline: true,
  errorMessage: !saving$[mediaId].peek()
    ? "Couldn't send your changes"
    : remove
      ? REMOVE_ERROR
      : SAVE_ERROR,
});

export const remoteOf = (mediaId: number) =>
  cachedEntry(cache, mediaId)?.progress ?? undefined;

/**
 * Compares with `remote`, or AniList's entry as it is now: the cache can
 * predate reading on another device, and saving over it would lower progress.
 */
export async function send(
  mediaId: number,
  pending: PendingEntry,
  remote: Remote,
): Promise<Remote> {
  const context = contextOf(mediaId, pending);
  const priorId = cachedEntry(cache, mediaId)?.id;
  const { data } =
    remote === undefined
      ? await client.query({
          query: MangaDetailDocument,
          variables: { id: mediaId },
          // Cached only when nothing is sent: AniList's older entry would
          // replace the queued one on screen until the write answers
          fetchPolicy: "no-cache",
          context,
        })
      : {};
  const media = data?.Media;
  const entry = remote === undefined ? media?.mediaListEntry : remote;
  const userId = session$.user.peek()?.id;

  // The account's lists now: one deleted since the edit is left out
  const lists =
    pending.edits?.customLists && userId != null
      ? await client.query({
          query: MangaListCountsDocument,
          variables: { userId },
          fetchPolicy: remote === undefined ? "network-only" : "cache-first",
          context,
        })
      : undefined;
  const write = pendingWrite(
    mediaId,
    pending,
    entry,
    media ? media.chapters : cachedMedia(cache, mediaId)?.chapters,
    new Date(),
    accountNames(lists?.data),
  );
  cache.batch({
    update: () => {
      if (!write && data)
        cache.writeQuery({
          query: MangaDetailDocument,
          variables: { id: mediaId },
          data,
        });
      if (media && userId != null)
        refileEntry(cache, userId, priorId, media, write != null);
      if (!write) rebasePending(mediaId, pending);
    },
  });
  const key = mangaKey("anilist", mediaId);
  if (!write) {
    // AniList had it already: an earlier try landed and its answer was lost.
    if (pending.remove || entry) noteSave(key, pending.before, entry);
    return entry ?? null;
  }
  if (write.kind === "delete") {
    await client.mutate({
      mutation: DeleteMangaTrackingDocument,
      variables: { id: write.id },
      context,
      update: (cache, { data }) => {
        if (data?.DeleteMediaListEntry?.deleted)
          fileDeleted(cache, session$.user.peek()?.id, mediaId, write.id);
        rebasePending(mediaId, pending);
      },
    });
    noteSave(key, entry, null);
    return null;
  }

  const { data: answer } = await client.mutate({
    mutation: SaveMangaTrackingDocument,
    variables: write.variables,
    context,
    update: (cache, { data }) => {
      fileSaved(
        cache,
        session$.user.peek()?.id,
        mediaId,
        data?.SaveMediaListEntry,
      );
      rebasePending(mediaId, pending);
    },
  });
  const saved = answer?.SaveMediaListEntry;
  noteSave(key, entry, saved);
  return saved ?? undefined;
}

/** Sends the changes kept offline, when signed in. */
export async function sendPending() {
  if (!network$.online.peek() || !session$.token.peek()) return;
  // Every answered query would start a send during AniList's wait otherwise
  if (Date.now() < heldUntil()) return;
  holdAfter(await flushPending(remoteOf, send));
}

/** After AniList's rate limit, holds every send and wakes the queue later. */
export function holdAfter(error: unknown) {
  const wait = rateLimitWait(error);
  if (wait) wakeAt(holdFor(wait));
}

/** Sends again when the hold ends: an idle screen sends no other query. */
function wakeAt(until: number) {
  setTimeout(() => {
    // A Home section's 429 made the wait longer
    if (heldUntil() > until) return wakeAt(heldUntil());
    endHold(until);
    void sendPending();
  }, until - Date.now());
}

const later = debouncer<void>(() => void sendPending(), 2_000);

// Counts and custom lists change on other devices too. Filtered from the
// active queries: by name, Apollo warns while none is watched.
const refetchCounts = () =>
  client
    .refetchQueries({
      include: "active",
      onQueryUpdated: (query) => query.queryName === "MangaListCounts",
    })
    .catch(() => {});

/** False until the launch send ends; till then the counts read the cache. */
export const launchSent$ = observable(false);

/** Fetched, not refetched: `refetchQueries` skips the cache-only counts. */
export const fetchCounts = () => {
  const userId = session$.user.peek()?.id;
  if (userId == null || !network$.online.peek()) return;
  void client
    .query({
      query: MangaListCountsDocument,
      variables: { userId },
      fetchPolicy: "network-only",
      context: { silent: true },
    })
    .catch(() => {});
};

void cacheRestored
  .then(() => {
    showPending();
    return sendPending();
  })
  .finally(() => {
    launchSent$.set(true);
    fetchCounts();
  });
AppState.addEventListener("change", (state) => {
  // After the queue; offline, onReconnect refetches once it's sent
  if (state === "active")
    void sendPending().finally(() => network$.online.peek() && refetchCounts());
  else if (state === "background")
    void finishOffScreen("Send changes", sendPending);
});
onAnswered(() => later.run());
// After the queue: answered sooner, AniList's older entries would cover the
// queued changes until each is sent
onReconnect(
  () =>
    void sendPending().finally(() =>
      client.refetchQueries({ include: "active" }),
    ),
);
