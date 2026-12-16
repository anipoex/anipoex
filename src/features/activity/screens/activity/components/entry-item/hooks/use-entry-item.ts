import { useFragment } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { MangaBaseFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { remoteOf } from "@/features/manga/state/send-pending";
import { pendingSummary, remoteProgress } from "../../../utils/summary";

/** The manga's cached title and cover, and one line for what waits. */
export function useEntryItem(mediaId: number) {
  const summary = useValue(() => {
    const pending = pendingEntries$[mediaId].get();
    if (!pending) return "";
    return pendingSummary(pending, remoteProgress(pending, remoteOf(mediaId)));
  });
  const { data } = useFragment({
    fragment: MangaBaseFragmentDoc,
    fragmentName: "MangaBase",
    from: { __typename: "Media", id: mediaId },
  });

  return {
    title: data?.title?.userPreferred ?? `Manga ${mediaId}`,
    cover: data?.coverImage?.medium,
    summary,
  };
}
