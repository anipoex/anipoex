import {
  type NativeStackNavigationProp,
  router,
  useLocalSearchParams,
  useNavigation,
} from "expo-router";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

/** `?track=` (a manga just added by hand) opens the tracking sheet once. */
export function useTrackParam(open: (presented: boolean) => void) {
  const navigation =
    useNavigation<
      NativeStackNavigationProp<Record<string, object | undefined>>
    >();
  const { track } = useLocalSearchParams<{ track?: string }>();
  // Read once: the param is cleared so a reload doesn't open it again.
  const [asked] = useState(() => !!track);
  useEffect(() => {
    if (!asked) return;
    router.setParams({ track: undefined });
    if (Platform.OS !== "ios") return open(true);
    // iOS presents no sheet while the add sheet is still leaving.
    const off = navigation.addListener("transitionEnd", () => {
      off();
      open(true);
    });
    return off;
  }, [asked, open, navigation]);
}
