import { Button, HStack, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityHint,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { memo } from "react";
import { useWindowDimensions } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { scoreBand } from "@/features/manga/utils/community-stats";
import { useThemeColor } from "@/hooks/use-theme-color";
import { openExternal } from "@/utils/open-external";
import type { ReviewItemProps } from "./review-item";

const AVATAR = 24;

/** A row of the detail's `List`; a tap opens the review on AniList. */
export const ReviewItem = memo(function ReviewItem({
  review,
}: ReviewItemProps) {
  // From AX1 (1.79) a summary of 4 lines holds only a few words.
  const whole = useWindowDimensions().fontScale >= 1.5;
  const overlay = useThemeColor("overlay");
  return (
    <Button
      onPress={() => openExternal(review.url)}
      modifiers={[
        buttonStyle("plain"),
        accessibilityLabel(review.spoken),
        accessibilityHint("Opens on AniList"),
      ]}
    >
      <HStack
        spacing={8}
        modifiers={[padding({ vertical: 16, horizontal: 16 }), ...ROW_FILL]}
      >
        <VStack
          alignment="leading"
          spacing={6}
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
          <HStack spacing={8}>
            <ZStack
              modifiers={[
                frame({ width: AVATAR, height: AVATAR }),
                background(overlay),
                clipShape("circle"),
              ]}
            >
              {review.avatar && <Image source={{ uri: review.avatar }} />}
            </ZStack>
            <Text
              textStyle="subheadline"
              weight="semibold"
              modifiers={[lineLimit(1)]}
            >
              {review.author}
            </Text>
          </HStack>
          <Text
            weight="medium"
            modifiers={[
              multilineTextAlignment("leading"),
              ...(whole ? [] : [lineLimit(4)]),
              fixedSize({ horizontal: false, vertical: true }),
            ]}
          >
            {review.summary}
          </Text>
          <HStack spacing={10}>
            {review.score !== undefined && (
              <Badge color={scoreBand(review.score)}>
                {`${review.score}/100`}
              </Badge>
            )}
            <HStack spacing={4}>
              <Icon name={Icons.thumbUp} size={13} muted />
              <Text
                textStyle="subheadline"
                modifiers={[foregroundStyle("secondary")]}
              >
                {String(review.votes)}
              </Text>
            </HStack>
          </HStack>
        </VStack>
        <Icon name={Icons.openExternal} size={14} muted />
      </HStack>
    </Button>
  );
});
