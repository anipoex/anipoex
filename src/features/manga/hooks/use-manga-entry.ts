import {
  skipToken,
  useApolloClient,
  useFragment,
  useQuery,
} from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useCallback, useState } from "react";
import { session$ } from "@/state/session";
import { MangaDetailDocument } from "../graphql/manga-detail.generated";
import { MangaDetailFragmentDoc } from "../graphql/manga-fragments.generated";
import { pendingEntries$ } from "../state/pending-entries";
import { refileEntry } from "../utils/file-entry";
import { toDetail } from "../utils/to-detail";
import { usePrequels } from "./use-prequels";

const CONTEXT = { errorMessage: "Couldn't load this manga" };

export function useMangaEntry(id: string) {
  const mediaId = Number(id);
  const valid = Number.isInteger(mediaId);
  const client = useApolloClient();
  const [refreshing, setRefreshing] = useState(false);

  const cached = useFragment({
    fragment: MangaDetailFragmentDoc,
    fragmentName: "MangaDetail",
    from: { __typename: "Media", id: mediaId },
  });

  // Cache-first even once the detail is cached: a detail from before Read
  // next's recommendations joined the query fetches once more to fill them.
  const { data, loading } = useQuery(
    MangaDetailDocument,
    valid ? { variables: { id: mediaId }, context: CONTEXT } : skipToken,
  );

  usePrequels(mediaId, data?.Media);

  const priorId = cached.data?.mediaListEntry?.id;
  // The client hits the network and the fragment above picks the data up.
  const refresh = useCallback(() => {
    if (!valid) return;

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
  }, [client, mediaId, priorId, valid]);

  // Partial while incomplete, so its half paints now. Once complete it wins:
  // the query's `@nonreactive` data never sees a later save.
  const media = cached.complete ? cached.data : (data?.Media ?? cached.data);

  // A retry then skips the cache, so it could never fill what's missing.
  const queued = useValue(() => pendingEntries$[mediaId].get() != null);

  return {
    manga: toDetail(mediaId, media),
    loading: loading && !cached.complete,
    /** The detail's request is in flight, a first load or a refresh. */
    fetching: loading || refreshing,
    refreshing,
    refresh,
    /** A change to this entry waits to be sent. */
    queued,
  };
}
