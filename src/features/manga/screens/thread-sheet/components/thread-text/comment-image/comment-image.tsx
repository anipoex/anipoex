import { Image } from "expo-image";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { PRESS } from "@/components/ui/press";
import { THUMB_HEIGHT } from "../../../constants";
import { FAILED } from "./constants";
import { useLoadState } from "./hooks/use-load-state";

export interface CommentImageProps {
  url: string;
}

/** A comment's image at thumbnail size, muted while it loads or if it fails. */
export function CommentImage({ url }: CommentImageProps) {
  const { state, onLoad, onError } = useLoadState(url);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${state === "failed" ? FAILED : "Image"}, opens it`}
      className={cn(
        "self-start overflow-hidden rounded-lg",
        state !== "loaded" && "bg-muted",
        PRESS,
      )}
      style={{ height: THUMB_HEIGHT, width: THUMB_HEIGHT * 1.6 }}
    >
      {state === "failed" ? (
        <View className="size-full items-center justify-center gap-1.5">
          <Icon name={Icons.imageOff} size={24} muted />
          <Typography type="body-xs" muted>
            {FAILED}
          </Typography>
        </View>
      ) : (
        <Image
          source={{ uri: url }}
          contentFit="contain"
          onLoad={onLoad}
          onError={onError}
          style={{ height: "100%", width: "100%" }}
        />
      )}
    </a>
  );
}
