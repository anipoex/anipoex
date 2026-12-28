import { useHeaderHeight } from "expo-router/react-navigation";
import { useEffect } from "react";
import { View, type ViewProps } from "react-native";

// One height for every screen with an inset; key it by route if headers differ.
let lastHeight = 0;

/**
 * Pads its content below the transparent header. On web the header's height
 * lands a frame late, so it starts from the last one seen.
 */
export function HeaderInsetView({ style, ...props }: ViewProps) {
  const measured = useHeaderHeight();
  const headerHeight = measured || lastHeight;

  // Syncs a cache outside React; written in render, the Compiler skips this.
  useEffect(() => {
    if (measured > 0) lastHeight = measured;
  }, [measured]);

  return <View style={[{ paddingTop: headerHeight }, style]} {...props} />;
}
