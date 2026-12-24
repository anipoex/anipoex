import type { ApolloCache } from "@apollo/client";
import {
  isSent,
  noteSave,
  queueSend,
} from "@/features/trackers/mangaupdates/state/sends";
import { cache, client } from "@/graphql/client";
import { isTransient } from "@/graphql/utils";
import { session$ } from "@/state/session";
import { failed, succeeded } from "@/utils/haptics";
import {
  DeleteMangaTrackingDocument,
  type DeleteMangaTrackingMutation,
  SaveMangaTrackingDocument,
  type SaveMangaTrackingMutation,
} from "../graphql/manga-tracking.generated";
import {
  cachedEntry,
  cachedFields,
  fileDeleted,
  fileSaved,
} from "./file-entry";
import { mangaKey } from "./manga-key";
import type { SaveVariables } from "./tracking-form";

export const SAVE_ERROR = "Couldn't save your changes";
export const REMOVE_ERROR = "Couldn't remove this from your list";

/**
 * Never the only feedback: the entry redraws, and the error link toasts. A
 * save kept for later (`queueOffline`) didn't fail, so it gets no failure buzz.
 */
export async function felt<T>(work: Promise<T>, queueOffline = false) {
  try {
    const result = await work;
    succeeded();
    return result;
  } catch (error) {
    if (!(queueOffline && isTransient(error))) failed();
    throw error;
  }
}

/** Files the saved entry in every cached list. */
export const onSaved =
  (mediaId: number) =>
  (cache: ApolloCache, { data }: { data?: SaveMangaTrackingMutation | null }) =>
    fileSaved(
      cache,
      session$.user.peek()?.id,
      mediaId,
      data?.SaveMediaListEntry,
    );

/** Takes the deleted entry out of every cached list. */
export const onDeleted =
  (mediaId: number) =>
  (
    cache: ApolloCache,
    { data }: { data?: DeleteMangaTrackingMutation | null },
    { variables }: { variables?: { id: number } },
  ) => {
    if (!data?.DeleteMediaListEntry?.deleted || variables == null) return;
    fileDeleted(cache, session$.user.peek()?.id, mediaId, variables.id);
  };

/**
 * `useSaveTracking`'s save, for a caller that can unmount before it answers
 * (a card that leaves the list as it is added).
 */
export async function saveTracking(
  mediaId: number,
  variables: SaveVariables,
  { queueOffline = false } = {},
) {
  const key = mangaKey("anilist", mediaId);
  // Read before the save writes over it.
  const entry = isSent(key) ? cachedEntry(cache, mediaId) : undefined;
  const before = entry && { ...entry, ...cachedFields(cache, entry.id) };
  const result = await felt(
    client.mutate({
      mutation: SaveMangaTrackingDocument,
      variables,
      context: { errorMessage: SAVE_ERROR, queueOffline },
      update: onSaved(mediaId),
    }),
    queueOffline,
  );
  const saved = result.data?.SaveMediaListEntry;
  if (saved) noteSave(key, before, saved);
  return saved;
}

/** `useSaveTracking`'s remove, for a caller that can unmount first. */
export async function removeTracking(
  mediaId: number,
  entryId: number,
  { queueOffline = false } = {},
) {
  await felt(
    client.mutate({
      mutation: DeleteMangaTrackingDocument,
      variables: { id: entryId },
      context: { errorMessage: REMOVE_ERROR, queueOffline },
      update: onDeleted(mediaId),
    }),
    queueOffline,
  );
  queueSend(mangaKey("anilist", mediaId), { remove: true });
}
