import type { SearchSource } from "@/features/manga/utils/search-params";
import { anilist } from "@/features/trackers/definitions";
import { canReach, trackers } from "@/features/trackers/registry";

/** AniList, then the sites this app can reach. */
export const SOURCES: {
  value: string;
  label: string;
  source: SearchSource | undefined;
}[] = [
  { value: "anilist", label: anilist.name, source: undefined },
  ...trackers
    .filter(canReach)
    .map(({ id, name }) => ({ value: id, label: name, source: id })),
];
