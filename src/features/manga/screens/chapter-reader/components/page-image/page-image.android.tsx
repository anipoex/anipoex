import { Image } from "expo-image";
import { cn } from "panelui-native/utils/cn";
import { memo, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import {
  BitmapRegionImage,
  bitmapRegionImageSize,
} from "@/components/native/bitmap-region-image";
import { Loader } from "@/components/ui/loader";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { PLACEHOLDER_RATIO } from "./constants";
import { usePageFocus } from "./hooks/use-page-focus";
import { usePageUri } from "./hooks/use-page-uri";
import { useRetry } from "./hooks/use-retry";
import { PageFailed } from "./page-failed";
import type { PageImageProps } from "./page-image";

interface Size {
  uri: string;
  width: number;
  height: number;
}

/**
 * Drawn in bands, each decoded alone: a 16000px strip decoded whole is a 58 MB
 * bitmap. A file the region decoder can't read (AVIF) is drawn whole.
 */
export const PageImage = memo(function PageImage({
  sourceId,
  page,
  onPress,
  onRetry,
}: PageImageProps) {
  const m3 = useThemeM3Colors();
  const { uri, failed, wasFailed, fail, drawn } = usePageUri(sourceId, page);
  const { ref, onLoaded } = usePageFocus();
  const { showFailed, busy, loading, retry } = useRetry(
    page,
    failed,
    wasFailed,
    onRetry,
    onLoaded,
  );
  const [size, setSize] = useState<Size>();
  // The file drawn whole, after its bands failed.
  const [whole, setWhole] = useState<string>();

  useEffect(() => {
    if (!uri) return;
    let current = true;
    bitmapRegionImageSize(uri).then(
      // No load event: a readable size counts as drawn. shortcut: if its bands
      // and whole file then both fail, it fails unannounced; re-arm if seen.
      ({ width, height }) => {
        if (!current) return;
        setSize((s) => (s?.uri === uri ? s : { uri, width, height }));
        drawn();
      },
      () => {
        if (current) setWhole(uri);
      },
    );
    return () => {
      current = false;
    };
  }, [uri, drawn]);

  const known = uri && size?.uri === uri ? size : undefined;
  const ratio = known ? known.width / known.height : PLACEHOLDER_RATIO;

  const wholeImage =
    uri && whole === uri ? (
      <Image
        source={{ uri }}
        contentFit="fill"
        style={{ width: "100%", height: "100%" }}
        onLoad={({ source }) => {
          setSize({ uri, width: source.width, height: source.height });
          drawn();
        }}
        onError={fail}
      />
    ) : null;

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
        className={cn("w-full", showFailed && "opacity-0")}
        style={{
          aspectRatio: ratio,
          backgroundColor: m3.surfaceContainerHighest,
        }}
      >
        {showFailed
          ? loading && wholeImage
          : (wholeImage ??
            (known ? (
              <BitmapRegionImage
                uri={known.uri}
                height={known.height}
                onError={() => setWhole(known.uri)}
                style={{ width: "100%", height: "100%" }}
              />
            ) : null))}
        {!uri && !showFailed ? (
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
