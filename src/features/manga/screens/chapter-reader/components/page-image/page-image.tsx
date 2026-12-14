import { Image } from "expo-image";
import { memo, useRef, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import type { SourcePage } from "@/features/extensions";
import { useThemeM3Colors } from "@/hooks/use-theme";
import { PLACEHOLDER_RATIO } from "./constants";
import { usePageUri } from "./hooks/use-page-uri";
import { useRetry } from "./hooks/use-retry";
import { PageFailed } from "./page-failed";

export interface PageImageProps {
  sourceId: string;
  page: SourcePage;
  /** Shows or hides the reader bar. */
  onPress: () => void;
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
  // A DOM element on web, where only this ref is read.
  const pressable = useRef<HTMLElement>(null);
  // The Retry that had focus is gone: hand it to the page, not to <body>.
  const onLoaded =
    Platform.OS === "web"
      ? () => {
          if (document.activeElement === document.body)
            pressable.current?.focus({ preventScroll: true });
        }
      : undefined;
  const { showFailed, busy, retry } = useRetry(
    page,
    failed,
    wasFailed,
    onRetry,
    onLoaded,
  );

  const image = uri ? (
    <Image
      source={{ uri }}
      contentFit="fill"
      style={{ width: "100%", height: "100%" }}
      onLoad={({ source }) => {
        setRatio(source.width / source.height);
        drawn();
      }}
      onError={fail}
    />
  ) : null;

  if (showFailed)
    return (
      <View>
        <PageFailed
          index={page.index}
          ratio={ratio}
          busy={busy}
          onRetry={retry}
        />
        {/* Loads unseen under the busy view, which stays till it draws */}
        {busy && image ? (
          <View
            className="absolute inset-0 opacity-0"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
          >
            {image}
          </View>
        ) : null}
      </View>
    );

  return (
    <Pressable
      ref={pressable as never}
      onPress={onPress}
      accessibilityLabel={`Page ${page.index + 1}`}
      className="bg-muted w-full"
      style={{
        aspectRatio: ratio,
        backgroundColor: m3?.surfaceContainerHighest,
      }}
    >
      {image}
    </Pressable>
  );
});
