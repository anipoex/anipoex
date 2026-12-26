import { Image } from "expo-image";
import { cn } from "panelui-native/utils/cn";
import { memo, useState } from "react";
import { type GestureResponderEvent, Pressable, View } from "react-native";
import { Loader } from "@/components/ui/loader";
import type { SourcePage } from "@/features/extensions";
import { useThemeM3Colors } from "@/hooks/use-theme";
import { PLACEHOLDER_RATIO } from "./constants";
import { usePageFocus } from "./hooks/use-page-focus";
import { usePageUri } from "./hooks/use-page-uri";
import { useRetry } from "./hooks/use-retry";
import { PageFailed } from "./page-failed";

export interface PageImageProps {
  sourceId: string;
  page: SourcePage;
  /** Shows or hides the reader bar, or zooms on a second tap. */
  onPress: (event: GestureResponderEvent) => void;
  /** Reloads the page list: image urls expire, so a plain retry may fail. */
  onRetry: () => Promise<boolean>;
}

/**
 * One page at full width, as tall as its image; memoized so the page counter
 * doesn't redraw every visible page.
 */
export const PageImage = memo(function PageImage({
  sourceId,
  page,
  onPress,
  onRetry,
}: PageImageProps) {
  const m3 = useThemeM3Colors();
  const [ratio, setRatio] = useState(PLACEHOLDER_RATIO);
  const { uri, failed, wasFailed, fail, drawn } = usePageUri(sourceId, page);
  const { ref, onLoaded } = usePageFocus();
  const { showFailed, busy, loading, retry } = useRetry(
    page,
    failed,
    wasFailed,
    onRetry,
    onLoaded,
  );

  return (
    <View>
      <Pressable
        ref={ref}
        onPress={onPress}
        disabled={showFailed}
        aria-hidden={showFailed}
        role="button"
        accessibilityLabel={`Page ${page.index + 1}`}
        aria-busy={!uri}
        // Not PRESS: its scale shrinks the whole page. The ring is an overlay,
        // since the image paints over an outline and the cell clips a ring.
        className={cn(
          "bg-muted focus-visible:after:border-ring w-full outline-none after:pointer-events-none after:absolute after:inset-0 focus-visible:after:border-3",
          showFailed && "opacity-0",
        )}
        style={{
          aspectRatio: ratio,
          backgroundColor: m3?.surfaceContainerHighest,
        }}
      >
        {uri && (!showFailed || loading) ? (
          <Image
            source={{ uri }}
            contentFit="fill"
            // The browser's own image drag would cancel a zoomed one.
            draggable={false}
            style={{ width: "100%", height: "100%" }}
            onLoad={({ source }) => {
              setRatio(source.width / source.height);
              drawn();
            }}
            onError={fail}
          />
        ) : !uri && !showFailed ? (
          <View className="flex-1 items-center justify-center">
            <Loader />
          </View>
        ) : null}
      </Pressable>
      {showFailed ? (
        <View className="absolute inset-0">
          <PageFailed
            index={page.index}
            ratio={ratio}
            busy={busy}
            onRetry={retry}
          />
        </View>
      ) : null}
    </View>
  );
});
