import { Button, HStack, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHint,
  accessibilityLabel,
  buttonStyle,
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
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { openExternal } from "@/utils/open-external";
import type { ReviewItemProps } from "./review-item";
import { reviewMeta } from "./utils";

/** A row of the detail's `List`; a tap opens the review on AniList. */
export const ReviewItem = memo(function ReviewItem({
  review,
}: ReviewItemProps) {
  // From AX1 (1.79) a summary of 4 lines holds only a few words.
  const whole = useWindowDimensions().fontScale >= 1.5;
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
          spacing={4}
          modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
        >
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
          <Text
            textStyle="subheadline"
            modifiers={[
              foregroundStyle("secondary"),
              multilineTextAlignment("leading"),
            ]}
          >
            {reviewMeta(review)}
          </Text>
        </VStack>
        <Icon name={Icons.openExternal} size={14} muted />
      </HStack>
    </Button>
  );
});
