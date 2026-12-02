import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import { session$ } from "@/state/session";
import { ReadNextDocument } from "../graphql/read-next.generated";
import {
  picksKey,
  type ReadNextItem,
  rankSuggestions,
  readNextPicks,
  readNextVariables,
} from "../utils/read-next";

/**
 * Suggestions from the manga the user read last, in one request that is sent
 * again only when those manga change. It reads the whole cached list, so call
 * it in the section that shows the result: each progress save re-renders it,
 * though `items` stays the same array while the picks do.
 */
export function useReadNext({ skip = false } = {}): {
  items: ReadNextItem[];
  /** Ranked ids, kept as a suggestion is filed: they key a query by value. */
  ids: string;
  loading: boolean;
  error: boolean;
  refetch: () => void;
} {
  const userId = useValue(() => session$.user.get()?.id);
  const format = useValue(() => session$.user.get()?.scoreFormat);
  const list = useQuery(
    MangaListDocument,
    skip || userId == null
      ? skipToken
      : {
          variables: wholeCollection(userId),
          fetchPolicy: "cache-first",
          context: { silent: true },
        },
  );
  const fresh = useMemo(
    () =>
      readNextPicks(
        list.data?.MediaListCollection?.lists?.flatMap(
          (group) => group?.entries ?? [],
        ) ?? [],
        format,
      ),
    [list.data, format],
  );
  // A progress save rebuilds the list, and so the picks, mostly unchanged.
  const pickKey = picksKey(fresh);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `pickKey` is `fresh`, by value.
  const picks = useMemo(() => fresh, [pickKey]);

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
    ids: useMemo(
      () =>
        rankSuggestions(picks, data, true)
          .map((item) => item.media.id)
          .join(),
      [picks, data],
    ),
    loading: list.loading || loading,
    error: error != null,
    // Apollo takes any argument as variables, and a button passes its event.
    refetch: () => void refetch().catch(() => {}),
  };
}
