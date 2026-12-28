import {
  createViewModifierEventListener,
  type ModifierConfig,
} from "@expo/ui/swift-ui/modifiers";
import { requireNativeView } from "expo";
import type {
  ImageProps as ExpoImageProps,
  ImageErrorEventData,
  ImageLoadEventData,
  ImageSource,
} from "expo-image";

/**
 * expo-image's props and events, so a screen moves to the native images by its
 * import. `onLoad`'s size is the decoded one: same aspect, maybe smaller.
 */
export interface NativeImageProps
  extends Pick<ExpoImageProps, "blurRadius" | "onLoad" | "onError"> {
  /** An https or `data:` URL, with headers (a `Referer` a host requires). */
  source: Pick<ImageSource, "uri" | "headers">;
  /**
   * `cover` crops to fill, `contain` fits it whole, `fill` stretches it.
   * Default `cover`.
   */
  contentFit?: Extract<
    ExpoImageProps["contentFit"],
    "cover" | "contain" | "fill"
  >;
  /** Fade-in in ms when the image arrives; 0 draws it at once. Default 250. */
  transition?: number;
}

export interface ImageProps extends NativeImageProps {
  modifiers?: ModifierConfig[];
}

type NativeProps = Omit<ImageProps, "onLoad" | "onError"> & {
  onLoad?: (event: { nativeEvent: ImageLoadEventData }) => void;
  onError?: (event: { nativeEvent: ImageErrorEventData }) => void;
};

const ImageView = requireNativeView<NativeProps>("Image", "ImageView");

/**
 * A SwiftUI image loaded by SDWebImage (`modules/image`). Not an `RNHostView`
 * image: `List.ForEach` recycling can leave a hosted view in a removed row.
 */
export function Image({ modifiers, onLoad, onError, ...props }: ImageProps) {
  return (
    <ImageView
      {...props}
      onLoad={onLoad && ((event) => onLoad(event.nativeEvent))}
      onError={onError && ((event) => onError(event.nativeEvent))}
      modifiers={modifiers}
      {...(modifiers ? createViewModifierEventListener(modifiers) : undefined)}
    />
  );
}
