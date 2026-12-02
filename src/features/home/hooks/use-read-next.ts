import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import { session$ } from "@/state/session";
import { ReadNextDocument } from "../graphql/read-next.generated";
import {
  type ReadNextItem,
  rankSuggestions,
  readNextPicks,
  readNextVariables,
} from "../utils/read-next";

/**
 * Suggestions from the manga the user read last, in one request that is sent
 * again only when those manga change. It reads the whole cached list, so call
 * it in the section that shows the result: each progress save re-renders it.
 */
export function useReadNext(): {
  items: ReadNextItem[];
  loading: boolean;
  error: boolean;
  refetch: () => void;
} {
  const userId = useValue(() => session$.user.get()?.id);
  const format = useValue(() => session$.user.get()?.scoreFormat);
  const list = useQuery(
    MangaListDocument,
    userId == null
      ? skipToken
      : {
          variables: wholeCollection(userId),
          fetchPolicy: "cache-first",
          context: { silent: true },
        },
  );
  const picks = useMemo(
    () =>
      readNextPicks(
        list.data?.MediaListCollection?.lists?.flatMap(
          (group) => group?.entries ?? [],
        ) ?? [],
        format,
      ),
    [list.data, format],
  );

  // Keyed on the ids: the same picks are the same query, served from the cache.
  const key = picks.map((pick) => pick.id).join();
  const variables = useMemo(
    () => readNextVariables(key ? key.split(",").map(Number) : []),
    [key],
  );
  const { data, loading, error, refetch } = useQuery(
    ReadNextDocument,
    key
      ? {
          variables,
          fetchPolicy: "cache-first",
          context: { errorMessage: "Couldn't load Read next" },
        }
      : skipToken,
  );

  return {
    items: useMemo(() => rankSuggestions(picks, data), [picks, data]),
    loading: list.loading || loading,
    error: error != null,
    // Apollo takes any argument as variables, and a button passes its event.
    refetch: () => void refetch().catch(() => {}),
  };
}
