import { useValue } from "@legendapp/state/react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect } from "react";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { followMoves, movesOf } from "@/features/local-catalog/utils/move-data";
import { keyParts } from "@/features/manga/utils/manga-key";
import { paramsKey } from "@/features/manga/utils/source-list-href";

/**
 * The manga the route's `source` and `id` name, or null for a bad link; a
 * moved manga's old link takes its new key, in the URL too.
 */
export function useRouteMangaKey() {
  const key = paramsKey(useLocalSearchParams());
  const current = useValue(() => {
    const docs = localCatalog$.docs.get();
    return key && docs
      ? followMoves(key, movesOf(docs.catalog, docs.progress))
      : key;
  });
  // The screen's own params: the router's would change whichever is on top.
  const navigation = useNavigation();
  useEffect(() => {
    if (current && current !== key)
      navigation.setParams(keyParts(current) as never);
  }, [current, key, navigation]);
  return current;
}
