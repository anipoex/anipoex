import { SECTIONS, type SectionId } from "../../../constants";
import type { HomeSectionsQuery } from "../../../graphql/home-sections.generated";
import { fromAniList } from "../../../utils/stale-sections";
import { hasContent } from "../components/home-section";

/** The title of the first of `ids` that AniList filled. */
export function firstLoaded(
  ids: SectionId[],
  data: HomeSectionsQuery | undefined,
) {
  const id = ids.find(
    (id) =>
      fromAniList(id) && hasContent(data?.[id as keyof HomeSectionsQuery]),
  );
  return id && SECTIONS[id].title;
}
