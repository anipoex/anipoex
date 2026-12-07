import { memo } from "react";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { openExternal } from "@/utils/open-external";
import type { ReviewItemProps } from "./review-item";
import { reviewMeta } from "./utils";

/** One segment of the reviews' group; a tap opens the review on AniList. */
export const ReviewItem = memo(function ReviewItem({
  review,
  index = 0,
  last = true,
}: ReviewItemProps) {
  const m3 = useThemeM3Colors();

  return (
    <SegmentedListItem
      index={index}
      count={last ? index + 1 : index + 2}
      colors={{ containerColor: m3.surfaceContainerLow }}
      onPress={() => openExternal(review.url)}
      accessibilityLabel={`${review.spoken}, opens on AniList`}
    >
      <Text style={{ fontWeight: "500" }} maxLines={4} overflow="ellipsis">
        {review.summary}
      </Text>
      <SegmentedListItem.Supporting>
        <Text style={{ typography: "bodyMedium" }}>{reviewMeta(review)}</Text>
      </SegmentedListItem.Supporting>
      <SegmentedListItem.Trailing>
        <Icon name={Icons.openExternal} size={18} color={m3.onSurfaceVariant} />
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
});
