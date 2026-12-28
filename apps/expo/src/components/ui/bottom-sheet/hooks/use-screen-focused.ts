import { NavigationContext } from "expo-router/react-navigation";
import { use, useEffect, useState } from "react";

/** Whether the screen holding the caller is on screen; outside one, true. */
export function useScreenFocused() {
  const navigation = use(NavigationContext);
  // `isFocused()` warns in render: a screen's first read waits for the effect.
  const [focused, setFocused] = useState(!navigation);

  useEffect(() => {
    if (!navigation) return;
    setFocused(navigation.isFocused());
    const offFocus = navigation.addListener("focus", () => setFocused(true));
    const offBlur = navigation.addListener("blur", () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  return focused;
}
