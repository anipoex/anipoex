import {
  skipToken,
  useApolloClient,
  useFragment,
  useQuery,
} from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useCallback, useState } from "react";
import { requestSync } from "@/features/sync/state/engine";
import { session$ } from "@/state/session";
import { MangaDetailDocument } from "../graphql/manga-detail.generated";
import { MangaDetailFragmentDoc } from "../graphql/manga-fragments.generated";
import { pendingEntries$ } from "../state/pending-entries";
import { localCatalog } from "../utils/catalog";
import { refileEntry } from "../utils/file-entry";
import { anilistIdOf, keyParts, type MangaKey } from "../utils/manga-key";
import { toDetail, toLocalDetail } from "../utils/to-detail";
import { usePrequels } from "./use-prequels";

const CONTEXT = { errorMessage: "Couldn't load this manga" };

/**
 * The manga's AniList detail, or a local one from the catalog gist's copy,
 * with no AniList request; none for any other key.
 */
export function useMangaEntry(key: MangaKey | null) {
  const mediaId = key && anilistIdOf(key);
  const isLocal = !!key && keyParts(key).source === "local";
  // The same object while the gist's copy of it is unchanged.
  const local = useValue(() =>
    isLocal && key ? localCatalog.entry(key) : undefined,
  );
  const client = useApolloClient();
  const [refreshing, setRefreshing] = useState(false);

  const cached = useFragment({
    fragment: MangaDetailFragmentDoc,
    fragmentName: "MangaDetail",
    from: mediaId == null ? null : { __typename: "Media", id: mediaId },
  });

  // Cache-first even once the detail is cached: a detail from before Read
  // next's recommendations joined the query fetches once more to fill them.
  const { data, loading } = useQuery(
    MangaDetailDocument,
    mediaId == null
      ? skipToken
      : { variables: { id: mediaId }, context: CONTEXT },
  );

  usePrequels(key, data?.Media);

  const priorId = cached.data?.mediaListEntry?.id;
  // The client hits the network and the fragment above picks the data up.
  const refresh = useCallback(() => {
    // A sync reads the gist; its own row in Settings shows a failure.
    if (isLocal) return requestSync().catch(() => {});
    if (mediaId == null) return;

    setRefreshing(true);
    // AniList's older entry would hide the queued change; its send files it.
    const queued = pendingEntries$[mediaId].peek() != null;
    return (
      client
        .query({
          query: MangaDetailDocument,
          variables: { id: mediaId },
          fetchPolicy: queued ? "no-cache" : "network-only",
          context: CONTEXT,
        })
        .then(({ data }) => {
          const userId = session$.user.peek()?.id;
          if (!queued && data?.Media && userId != null) {
            refileEntry(client.cache, userId, priorId, data.Media);
          }
        })
        // The error link already toasts it; rejecting would go unhandled.
        .catch(() => {})
        .finally(() => setRefreshing(false))
    );
  }, [client, mediaId, priorId, isLocal]);

  // Partial while incomplete, so its half paints now. Once complete it wins:
  // the query's `@nonreactive` data never sees a later save.
  const media = cached.complete ? cached.data : (data?.Media ?? cached.data);

  // A retry then skips the cache, so it could never fill what's missing.
  const queued = useValue(
    () => mediaId != null && pendingEntries$[mediaId].get() != null,
  );

  return {
    manga: local
      ? toLocalDetail(local)
      : mediaId == null
        ? undefined
        : toDetail(mediaId, media),
    loading: loading && !cached.complete,
    /** The detail's request is in flight, a first load or a refresh. */
    fetching: loading || refreshing,
    refreshing,
    refresh,
    /** A change to this entry waits to be sent. */
    queued,
  };
}
