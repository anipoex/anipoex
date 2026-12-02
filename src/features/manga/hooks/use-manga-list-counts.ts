import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { session$ } from "@/state/session";
import { MangaListCountsDocument } from "../graphql/manga-list.generated";
import { toCounts, toCustomLists, toMembership } from "../utils/to-counts";

/**
 * Cached, then AniList's: the persisted cache would show the last session's.
 * `cacheFirst` suits a screen opened often: saves rewrite the cached counts.
 */
function useCountsQuery(cacheFirst = false) {
  const userId = useValue(session$.user)?.id;
  return useQuery(
    MangaListCountsDocument,
    userId == null
      ? skipToken
      : {
          variables: { userId },
          fetchPolicy: cacheFirst ? "cache-first" : "cache-and-network",
          nextFetchPolicy: "cache-first",
          context: { silent: true },
        },
  ).data;
}

/** Totals for every list, in one light query (ids only). */
export function useMangaListCounts() {
  const data = useCountsQuery();
  return useMemo(() => toCounts(data), [data]);
}

/** The account's custom lists with their totals, null until loaded. */
export function useCustomLists({ cacheFirst = false } = {}) {
  const data = useCountsQuery(cacheFirst);
  return useMemo(() => toCustomLists(data), [data]);
}

/** Each entry's status and custom lists, by list entry id. */
export function useListMembership() {
  const data = useCountsQuery();
  return useMemo(() => toMembership(data), [data]);
}
