import { type NativeStackNavigationOptions, useNavigation } from "expo-router";
import { useCallback, useRef } from "react";
import { Platform, type ScrollViewProps } from "react-native";
import { LARGE_TITLE_HEIGHT } from "@/components/layout/header/constants";
import { collapses } from "./utils";

/** Collapsing gives this back to the scroller; Material's bar never resizes. */
const GIVES_BACK = Platform.OS === "web" ? LARGE_TITLE_HEIGHT : 0;

/** Spread onto the screen's scroller — the one the header should react to. */
export type HeaderScrollProps = Pick<
  ScrollViewProps,
  | "contentContainerStyle"
  | "onScroll"
  | "scrollEventThrottle"
  | "contentInsetAdjustmentBehavior"
>;

export function useHeaderScroll(): HeaderScrollProps {
  const setScrolled = useSetHeaderScrolled();
  const scrolled = useRef(false);

  return {
    scrollEventThrottle: 16,
    onScroll: ({ nativeEvent }) => {
      const next = collapses(nativeEvent, {
        collapsed: scrolled.current,
        givesBack: GIVES_BACK,
      });
      if (next === scrolled.current) return;

      scrolled.current = next;
      setScrolled(next);
    },
  };
}

/**
 * Header scrolled state, for scrollers with no `onScroll` (Compose lists):
 * the header draws it, on Android in the theme's color of the moment.
 */
export function useSetHeaderScrolled() {
  const navigation = useNavigation();

  return useCallback(
    (scrolled: boolean) =>
      navigation.setOptions({
        headerShadowVisible: scrolled,
      } satisfies NativeStackNavigationOptions),
    [navigation],
  );
}
