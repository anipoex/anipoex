import type { SectionId } from "../constants";
import type { HomeSectionsQueryVariables } from "../graphql/home-sections.generated";

/**
 * `continue`, `seasons`, `reading` and `because` have no flag: they come from
 * local reading state and the cache, the viewer's activity and Read next's.
 */
export function sectionVariables(
  visible: SectionId[],
  userId: number,
  now: Date,
): HomeSectionsQueryVariables {
  const on = (id: SectionId) => visible.includes(id);
  return {
    userId,
    // FuzzyDateInt is YYYYMMDD; zeros make it January 1st.
    year: Number(`${now.getFullYear()}0000`),
    trending: on("trending"),
    genres: on("genres"),
    following: on("following"),
    releasing: on("releasing"),
    new: on("new"),
    top: on("top"),
    manhwa: on("manhwa"),
    planning: on("planning"),
    global: on("global"),
  };
}
