import { type Href, useNavigation, useRouter } from "expo-router";
import { useEffect } from "react";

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
  useEffect(() => {
    const state = navigation.getState();
    if (!state || isOver(state)) return;
    router.replace(base);
    router.push(self);
  }, [navigation, router, isOver, base, self]);
}
