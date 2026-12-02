import {
  skipToken,
  useApolloClient,
  useFragment,
  useQuery,
} from "@apollo/client/react";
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
    // AniList's older entry would hide the queued change; its send files it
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

  // `cached.data` is partial when incomplete, so the list's half paints now and
  // the fetch fills the rest in. Once complete it wins: the query spreads its
  // fragment `@nonreactive`, so its data never sees a later save.
  const media = cached.complete ? cached.data : (data?.Media ?? cached.data);

  return {
    manga: toDetail(mediaId, media),
    loading: loading && !cached.complete,
    refreshing,
    refresh,
  };
}
