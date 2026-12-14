import { Box, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  matchParentSize,
  Shapes,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { memo } from "react";
import { Image } from "@/components/native/jetpack-compose/image";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { scoreBand } from "@/features/manga/utils/community-stats";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { openExternal } from "@/utils/open-external";
import type { ReviewItemProps } from "./review-item";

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
      <SegmentedListItem.Leading>
        <Box
          modifiers={[
            size(40, 40),
            clip(Shapes.Circle),
            background(m3.surfaceContainerHighest),
          ]}
        >
          {review.avatar && (
            <Image
              source={{ uri: review.avatar }}
              modifiers={[matchParentSize()]}
            />
          )}
        </Box>
      </SegmentedListItem.Leading>
      <SegmentedListItem.Overline>
        <Text style={{ typography: "labelMedium" }} maxLines={1}>
          {review.author}
        </Text>
      </SegmentedListItem.Overline>
      <Text style={{ fontWeight: "500" }} maxLines={4} overflow="ellipsis">
        {review.summary}
      </Text>
      <SegmentedListItem.Supporting>
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 10 }}
        >
          {review.score !== undefined && (
            <Badge color={scoreBand(review.score)}>
              {`${review.score}/100`}
            </Badge>
          )}
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 4 }}
          >
            <Icon name={Icons.thumbUp} size={16} color={m3.onSurfaceVariant} />
            <Text style={{ typography: "bodyMedium" }}>
              {String(review.votes)}
            </Text>
          </Row>
        </Row>
      </SegmentedListItem.Supporting>
      <SegmentedListItem.Trailing>
        <Icon name={Icons.openExternal} size={18} color={m3.onSurfaceVariant} />
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
});
