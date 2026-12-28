import { isSent, noteSave } from "@/features/trackers/state/sends";
import { cache, client } from "@/graphql/client";
import { session$ } from "@/state/session";
import { failed, succeeded } from "@/utils/haptics";
import { SaveMangaTrackingDocument } from "../graphql/manga-tracking.generated";
import { cachedEntry, cachedFields, fileSaved } from "./file-entry";
import { mangaKey } from "./manga-key";
import type { SaveVariables } from "./tracking-form";

export const SAVE_ERROR = "Couldn't save your changes";
export const REMOVE_ERROR = "Couldn't remove this from your list";

/** Never the only feedback: the entry redraws, and the error link toasts. */
async function felt<T>(work: Promise<T>) {
  try {
    const result = await work;
    succeeded();
    return result;
  } catch (error) {
    failed();
    throw error;
  }
}

/**
 * Saves with no queue, for work that goes on only once AniList has it (a link,
 * a move). Every other change to an entry goes through `saveEntry`.
 */
export async function saveTracking(mediaId: number, variables: SaveVariables) {
  const key = mangaKey("anilist", mediaId);
  // Read before the save writes over it.
  const entry = isSent(key) ? cachedEntry(cache, mediaId) : undefined;
  const before = entry && { ...entry, ...cachedFields(cache, entry.id) };
  const result = await felt(
    client.mutate({
      mutation: SaveMangaTrackingDocument,
      variables,
      context: { errorMessage: SAVE_ERROR },
      update: (cache, { data }) =>
        fileSaved(
          cache,
          session$.user.peek()?.id,
          mediaId,
          data?.SaveMediaListEntry,
        ),
    }),
  );
  const saved = result.data?.SaveMediaListEntry;
  if (saved) noteSave(key, before, saved);
  return saved;
}
