import { useMutation } from "@apollo/client/react";
import {
  DeleteMangaTrackingDocument,
  SaveMangaTrackingDocument,
} from "../graphql/manga-tracking.generated";
import {
  felt,
  onDeleted,
  onSaved,
  REMOVE_ERROR,
  SAVE_ERROR,
} from "../utils/save-tracking";
import type { SaveVariables } from "../utils/tracking-form";

/** Without a `mediaId` (nothing loaded yet) the cache isn't updated. */
export function useSaveTracking(mediaId: number | undefined) {
  const [saveEntry, { loading: saving }] = useMutation(
    SaveMangaTrackingDocument,
    {
      context: { errorMessage: SAVE_ERROR },
      update: mediaId == null ? undefined : onSaved(mediaId),
    },
  );

  const [deleteEntry, { loading: removing }] = useMutation(
    DeleteMangaTrackingDocument,
    {
      context: { errorMessage: REMOVE_ERROR },
      update: mediaId == null ? undefined : onDeleted(mediaId),
    },
  );

  return {
    saving,
    removing,
    /**
     * `queueOffline`: the caller keeps the change when AniList can't take it
     * now (no connection, its rate limit or a server error).
     */
    save: async (variables: SaveVariables, { queueOffline = false } = {}) => {
      const result = await felt(
        saveEntry({
          variables,
          context: (base) => ({ ...base, queueOffline }),
        }),
        queueOffline,
      );
      return result.data?.SaveMediaListEntry;
    },
    remove: async (entryId: number, { queueOffline = false } = {}) => {
      await felt(
        deleteEntry({
          variables: { id: entryId },
          context: (base) => ({ ...base, queueOffline }),
        }),
        queueOffline,
      );
    },
  };
}
