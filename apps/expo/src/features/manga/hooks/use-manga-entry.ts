import {
  skipToken,
  useApolloClient,
  useFragment,
  useQuery,
} from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useCallback, useEffect, useState } from "react";
import { requestSync } from "@/features/sync/state/engine";
import { canReach, findTracker } from "@/features/trackers/registry";
import { fetchSeries, seriesOf } from "@/features/trackers/state/series";
import { isStale, seriesManga } from "@/features/trackers/utils/series-manga";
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
 * The manga's AniList detail, or one from the catalog gist's copy (local or
 * tracked elsewhere) with no AniList request; a tracker's series not in
 * your lists comes from the device's cache of it.
 */
export function useMangaEntry(key: MangaKey | null) {
  const mediaId = key && anilistIdOf(key);
  const parts = key ? keyParts(key) : undefined;
  const isLocal = !!parts && parts.source !== "anilist";
  const tracker = findTracker(parts?.source);
  const trackerId = tracker?.id;
  const reachable = !!tracker && canReach(tracker);
  const seriesId = trackerId && parts?.id;
  // The same object while the gist's or the cache's copy is unchanged.
  const local = useValue(() => {
    if (!isLocal || !key) return undefined;
    const listed = localCatalog.entry(key);
    if (listed || !trackerId || !seriesId) return listed;
    const cached = seriesOf(trackerId).byId.get()?.[seriesId];
    return cached && seriesManga(trackerId, cached);
  });
  // True from the first render, or an uncached series flashes "not found".
  const [fetchingSeries, setFetchingSeries] = useState(
    () =>
      !!trackerId &&
      !!seriesId &&
      reachable &&
      isStale(seriesOf(trackerId).byId.peek()?.[seriesId], Date.now()),
  );
  const [seriesFailed, setSeriesFailed] = useState(false);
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

  const loadSeries = useCallback(
    (force: boolean) => {
      if (!trackerId || !seriesId || !reachable) return;
      const cached = seriesOf(trackerId).byId.peek()?.[seriesId];
      if (!force && !isStale(cached, Date.now())) return;
      setFetchingSeries(true);
      setSeriesFailed(false);
      // A failure keeps the cached copy; a missing series reads as not found.
      return fetchSeries(trackerId, seriesId)
        .catch(() => setSeriesFailed(true))
        .finally(() => setFetchingSeries(false));
    },
    [trackerId, seriesId, reachable],
  );

  useEffect(() => {
    loadSeries(false);
  }, [loadSeries]);

  const priorId = cached.data?.mediaListEntry?.id;
  // The client hits the network and the fragment above picks the data up.
  const refresh = useCallback(() => {
    // A sync reads the gist; its own row in Settings shows a failure.
    if (isLocal)
      return Promise.all([requestSync().catch(() => {}), loadSeries(true)]);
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
  }, [client, mediaId, priorId, isLocal, loadSeries]);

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
    loading: (loading && !cached.complete) || (fetchingSeries && !local),
    /** The detail's request is in flight, a first load or a refresh. */
    fetching: loading || refreshing || fetchingSeries,
    refreshing,
    refresh,
    /** The tracker couldn't be reached and nothing of the series is cached. */
    unreachable: seriesFailed && !local,
    /** A change to this entry waits to be sent. */
    queued,
  };
}
