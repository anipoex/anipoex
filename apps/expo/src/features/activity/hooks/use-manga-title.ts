import { useFragment } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { MangaBaseFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { localCatalog } from "@/features/manga/utils/catalog";
import {
  anilistIdOf,
  keyParts,
  type MangaKey,
} from "@/features/manga/utils/manga-key";
import { findTracker, trackers } from "@/features/trackers/registry";
import { sendsOf } from "@/features/trackers/state/sends";
import { seriesOf } from "@/features/trackers/state/series";

/** A manga's cached title and cover, wherever it's kept. */
export function useMangaTitle(key: MangaKey | null) {
  const mediaId = key && anilistIdOf(key);
  const local = () =>
    key && mediaId == null ? localCatalog.entry(key)?.media : undefined;
  const localTitle = useValue(() => {
    const title = local()?.title?.userPreferred;
    if (title || !key) return title;
    const deleted = trackers
      .map(({ id }) => sendsOf(id)[key].title.get())
      .find(Boolean);
    const { source, id } = keyParts(key);
    const tracker = findTracker(source);
    return deleted ?? (tracker && seriesOf(tracker.id).byId.get()?.[id]?.title);
  });
  const localCover = useValue(() => local()?.coverImage?.medium);
  const { data } = useFragment({
    fragment: MangaBaseFragmentDoc,
    fragmentName: "MangaBase",
    from: mediaId ? { __typename: "Media", id: mediaId } : null,
  });

  return mediaId
    ? {
        title: data?.title?.userPreferred ?? `Manga ${mediaId}`,
        cover: data?.coverImage?.medium,
      }
    : { title: localTitle ?? "Deleted manga", cover: localCover };
}
