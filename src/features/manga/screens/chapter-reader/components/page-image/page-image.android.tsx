import { Image } from "expo-image";
import { memo, useEffect, useState } from "react";
import { Pressable } from "react-native";
import {
  BitmapRegionImage,
  bitmapRegionImageSize,
} from "@/components/native/bitmap-region-image";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { PLACEHOLDER_RATIO } from "./constants";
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
  const { uri, failed, wasFailed, fail } = usePageUri(sourceId, page);
  const { showFailed, busy, retry } = useRetry(
    page,
    uri,
    failed,
    wasFailed,
    onRetry,
  );
  const [size, setSize] = useState<Size>();
  // The file drawn whole, after its bands failed.
  const [whole, setWhole] = useState<string>();

  useEffect(() => {
    if (!uri) return;
    let current = true;
    bitmapRegionImageSize(uri).then(
      ({ width, height }) => {
        if (current) setSize({ uri, width, height });
      },
      () => {
        if (current) setWhole(uri);
      },
    );
    return () => {
      current = false;
    };
  }, [uri]);

  const known = uri && size?.uri === uri ? size : undefined;
  const ratio = known ? known.width / known.height : PLACEHOLDER_RATIO;

  if (showFailed)
    return (
      <PageFailed
        index={page.index}
        ratio={ratio}
        busy={busy}
        onRetry={retry}
      />
    );

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={`Page ${page.index + 1}`}
      className="w-full"
      style={{ aspectRatio: ratio, backgroundColor: m3.onSurfaceVariant }}
    >
      {uri && whole === uri ? (
        <Image
          source={{ uri }}
          contentFit="fill"
          style={{ width: "100%", height: "100%" }}
          onLoad={({ source }) =>
            setSize({ uri, width: source.width, height: source.height })
          }
          onError={fail}
        />
      ) : known ? (
        <BitmapRegionImage
          uri={known.uri}
          height={known.height}
          onError={() => setWhole(known.uri)}
          style={{ width: "100%", height: "100%" }}
        />
      ) : null}
    </Pressable>
  );
});
