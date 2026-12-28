import { useFragment } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { localCatalog } from "@/features/manga/utils/catalog";
import { anilistIdOf, type MangaKey } from "@/features/manga/utils/manga-key";

/** A card's title, cover and progress: AniList's cache, or the local catalog's. */
export function useContinueMedia(key: MangaKey) {
  const id = anilistIdOf(key);
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: id == null ? null : { __typename: "Media", id },
  });
  const local = useValue(() =>
    id == null ? localCatalog.entry(key)?.media : undefined,
  );
  return local ?? data;
}
