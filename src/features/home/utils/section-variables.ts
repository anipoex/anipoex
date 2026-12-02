import type { SectionId } from "../constants";
import type { HomeSectionsQueryVariables } from "../graphql/home-sections.generated";

/**
 * `continue` and `because` have no flag: one comes from local reading state,
 * the other (Read next) from a query of its own.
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
