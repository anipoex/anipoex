import {
  createViewModifierEventListener,
  type ModifierConfig,
} from "@expo/ui/jetpack-compose/modifiers";
import { requireNativeView } from "expo";
import type { ImageErrorEventData, ImageLoadEventData } from "expo-image";
import type { NativeImageProps } from "@/components/native/swift-ui/image";

export interface ImageProps extends NativeImageProps {
  /** Needs a size (`matchParentSize()`, `size(…)`) or it draws nothing. */
  modifiers?: ModifierConfig[];
}

type NativeProps = Omit<ImageProps, "onLoad" | "onError"> & {
  onLoad?: (event: { nativeEvent: ImageLoadEventData }) => void;
  onError?: (event: { nativeEvent: ImageErrorEventData }) => void;
};

const ImageView = requireNativeView<NativeProps>("Image", "ImageView");

/**
 * A Compose image loaded by Glide (`modules/image`) at its drawn size. Not
 * @expo/ui's `Image` for a URL: it decodes at full size and crashes on big ones.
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
