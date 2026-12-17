import type { SearchSource } from "@/features/manga/utils/search-params";
import { anilist, mangaupdates } from "@/features/trackers/definitions";

export const SOURCES: {
  value: string;
  label: string;
  source: SearchSource | undefined;
}[] = [
  { value: "anilist", label: anilist.name, source: undefined },
  { value: "mangaupdates", label: mangaupdates.name, source: "mangaupdates" },
];
