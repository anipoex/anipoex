import { useEffect } from "react";
import { Linking } from "react-native";

interface Opener {
  addListener(
    event: "onOpen",
    listener: (event: { url: string }) => void,
  ): { remove(): void };
}

/**
 * Opens a tapped notification's link while the app runs; the one that
 * launched it comes as the listener is added.
 */
export function useOpenedLinks(native: Opener) {
  useEffect(() => {
    const sub = native.addListener("onOpen", ({ url }) => {
      void Linking.openURL(url);
    });
    return () => sub.remove();
  }, [native]);
}
