import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { session$ } from "@/state/session";
import { MangaListCountsDocument } from "../graphql/manga-list.generated";
import { launchSent$ } from "../state/send-pending";
import { localCatalog } from "../utils/catalog";
import { addLocalCounts, addLocalToLists } from "../utils/local-entries";
import { toCounts, toCustomLists, toMembership } from "../utils/to-counts";

/**
 * Cached, then AniList's (at launch, once the queue is sent); `cacheFirst` for
 * a screen opened often, whose counts the saves rewrite.
 */
function useCountsQuery(cacheFirst = false) {
  const userId = useValue(session$.user)?.id;
  const sent = useValue(launchSent$);
  return useQuery(
    MangaListCountsDocument,
    userId == null
      ? skipToken
      : {
          variables: { userId },
          fetchPolicy: !sent
            ? "cache-only"
            : cacheFirst
              ? "cache-first"
              : "cache-and-network",
          nextFetchPolicy: "cache-first",
          context: { silent: true },
        },
  ).data;
}

/** Totals for every list, in one light query (ids only), local manga added. */
export function useMangaListCounts() {
  const data = useCountsQuery();
  const local = useValue(() => localCatalog.list());
  return useMemo(() => addLocalCounts(toCounts(data), local), [data, local]);
}

/** The account's custom lists with their totals, null until loaded. */
export function useCustomLists({ cacheFirst = false } = {}) {
  const data = useCountsQuery(cacheFirst);
  const local = useValue(() => localCatalog.list());
  return useMemo(
    () => addLocalToLists(toCustomLists(data), local),
    [data, local],
  );
}

/** Each entry's status and custom lists, by list entry id. */
export function useListMembership() {
  const data = useCountsQuery();
  return useMemo(() => toMembership(data), [data]);
}
