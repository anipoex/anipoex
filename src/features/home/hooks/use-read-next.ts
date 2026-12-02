import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useMemo } from "react";
import { MangaRecommendationsFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import { session$ } from "@/state/session";
import {
  type CachedRecommendations,
  pickCandidates,
  picksKey,
  type ReadNextItem,
  rankSuggestions,
} from "../utils/read-next";

/**
 * Suggestions from the manga the user read, out of the recommendations their
 * cached details hold: no request of its own. A manga counts once its detail
 * is opened on this device, by the detail screen or the reader. It reads the
 * whole cached list, so call it in the section that shows the result.
 */
export function useReadNext({ skip = false } = {}): {
  items: ReadNextItem[];
  loading: boolean;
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
      pickCandidates(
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
  const candidates = useMemo(() => fresh, [pickKey]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `pickKey` is `candidates`' ids.
  const from = useMemo(
    () => candidates.map(({ id }) => ({ __typename: "Media" as const, id })),
    [pickKey],
  );
  const cached = useFragment({
    fragment: MangaRecommendationsFragmentDoc,
    fragmentName: "MangaRecommendations",
    from,
  });
  const data = cached.data as CachedRecommendations[];

  return {
    items: useMemo(() => rankSuggestions(candidates, data), [candidates, data]),
    loading: list.loading,
  };
}
