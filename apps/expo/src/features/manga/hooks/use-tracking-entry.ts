import { useFragment } from "@apollo/client/react";
import { MangaTrackingFragmentDoc } from "../graphql/manga-fragments.generated";

/**
 * `MangaDetail` spreads this fragment `@nonreactive`, so only callers of this
 * re-render when one of its fields changes.
 */
export function useTrackingEntry(id: number | null | undefined) {
  const { data } = useFragment({
    fragment: MangaTrackingFragmentDoc,
    fragmentName: "MangaTracking",
    from: id == null ? null : { __typename: "MediaList", id },
  });

  return data;
}

export type MangaTracking = ReturnType<typeof useTrackingEntry>;
