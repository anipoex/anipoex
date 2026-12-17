import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { anilist } from "@/features/trackers/definitions";
import { openExternal } from "@/utils/open-external";
import type { CommunityState } from "../../community";

interface ReviewsStateProps extends CommunityState {
  mangaId: number;
  /** The detail's fields are in, so there are no reviews to list. */
  complete: boolean;
}

/** In place of the reviews: the detail loading, failed, or none written. */
export function ReviewsState({
  mangaId,
  complete,
  loading,
  onRetry,
}: ReviewsStateProps) {
  if (complete)
    return (
      <EmptyState
        title="No reviews yet"
        description="Reviews written on AniList show here. Write the first one there."
        actions={[
          {
            label: "Open reviews on AniList",
            onPress: () => openExternal(`${anilist.mangaUrl(mangaId)}/reviews`),
          },
        ]}
      />
    );
  return loading ? (
    <LoadingState />
  ) : (
    <EmptyState
      title="Couldn't load reviews"
      description="AniList didn't answer. Check your connection and try again."
      actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
    />
  );
}
