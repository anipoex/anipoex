import { useLocalSearchParams } from "expo-router";
import { paramsKey } from "@/features/manga/utils/source-list-href";

/** The manga the route's `source` and `id` name, or null for a bad link. */
export const useRouteMangaKey = () => paramsKey(useLocalSearchParams());
