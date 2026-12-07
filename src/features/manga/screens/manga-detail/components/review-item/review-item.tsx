import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { Icon, Icons } from "@/components/ui/icon";
import type { Review } from "../../utils/reviews";
import { reviewMeta } from "./utils";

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

/** A review's summary over who wrote it and how it scored; opens AniList. */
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
        <Frame.Title as="p" className="line-clamp-4 whitespace-normal!">
          {review.summary}
        </Frame.Title>
        <Frame.Description className="whitespace-normal!">
          {reviewMeta(review)}
        </Frame.Description>
      </Frame.Content>
      <Frame.Actions>
        <Icon name={Icons.openExternal} size={16} muted />
      </Frame.Actions>
    </Frame.Row>
  );
});
