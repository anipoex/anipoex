import { Typography } from "panelui-native/components/typography";
import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { scoreBand } from "@/features/manga/utils/community-stats";
import type { Review } from "../../utils/reviews";

export interface ReviewItemProps {
  review: Review;
  /**
   * Its place in the list, for its corners.
   * @platform android
   */
  index?: number;
  /**
   * Ends the group: a boolean, so a new page re-renders only the old last row.
   * @platform android
   */
  last?: boolean;
}

/** Who wrote a review, its score and helpful votes; opens AniList. */
export const ReviewItem = memo(function ReviewItem({
  review,
}: ReviewItemProps) {
  return (
    <Frame.Row
      href={review.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${review.spoken}, opens on AniList`}
    >
      <Frame.Content>
        <View className="mb-1 flex-row items-center gap-2">
          <Avatar src={review.avatar} name={review.author} size="xs" />
          <Typography type="small" weight="semibold" numberOfLines={1}>
            {review.author}
          </Typography>
        </View>
        <Frame.Title as="p" className="line-clamp-4 whitespace-normal!">
          {review.summary}
        </Frame.Title>
        <Frame.Description className="mt-1 flex items-center gap-2.5">
          {review.score !== undefined && (
            <Badge color={scoreBand(review.score)}>{review.score}/100</Badge>
          )}
          <span className="inline-flex items-center gap-1">
            <Icon name={Icons.thumbUp} size={14} inline muted />
            {review.votes}
          </span>
        </Frame.Description>
      </Frame.Content>
      <Frame.Actions>
        <Icon name={Icons.openExternal} size={16} muted />
      </Frame.Actions>
    </Frame.Row>
  );
});
