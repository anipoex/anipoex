import { type Href, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { type MangaKey, mangaHref } from "@/features/manga/utils/manga-key";
import { isOverDetail } from "@/features/manga/utils/source-list-href";
import { useRouteMangaKey } from "./use-route-manga-key";

type StackState = {
  routes: { name: string; params?: object }[];
  index: number;
};

/**
 * A linked sheet has nothing under it: it swaps itself for `base` and pushes
 * itself back. `unstable_settings.anchor` made later iOS pushes open as sheets.
 */
export function useSheetOver(
  isOver: (state: StackState) => boolean,
  base: Href,
  self: Href,
) {
  const navigation = useNavigation();
  const router = useRouter();
  // Routing is queued: a re-run before it lands stacked a second base.
  const checked = useRef(false);
  useEffect(() => {
    const state = navigation.getState();
    if (checked.current || !state) return;
    checked.current = true;
    if (isOver(state)) return;
    router.replace(base);
    router.push(self);
  }, [navigation, router, isOver, base, self]);
}

/** `useSheetOver` for a sheet over the route's manga detail; its key. */
export function useSheetOverDetail(self: (key: MangaKey) => Href) {
  const key = useRouteMangaKey();
  // A bad link has no detail to put under it.
  useSheetOver(
    (state) => !key || isOverDetail(state, key),
    key ? mangaHref(key) : "/",
    key ? self(key) : "/",
  );
  return key;
}
