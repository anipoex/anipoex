import { EmptyState } from "@/components/blocks/empty-state";
import {
  hasSearch,
  narrowsRecommended,
  type SearchParams,
} from "@/features/manga/utils/search-params";

export function SearchEmpty({
  params,
  error,
  onRetry,
  onSearchAll,
}: {
  params: SearchParams;
  error: boolean;
  onRetry: () => void;
  /** Leaves the recommendations, keeping the text and filters. */
  onSearchAll: () => void;
}) {
  if (params.recommended) {
    return narrowsRecommended(params) ? (
      <EmptyState
        title="No recommendations match"
        description={
          params.q
            ? `None match “${params.q}”. Try other words or filters.`
            : "Try other filters, or turn them off."
        }
        actions={[{ label: "Search AniList", onPress: onSearchAll }]}
      />
    ) : (
      <EmptyState
        title="Nothing to suggest yet"
        description="Open a manga you read and its suggestions show up here."
      />
    );
  }
  if (!hasSearch(params)) {
    return (
      <EmptyState
        title="Search AniList"
        description="Type a title and press search."
      />
    );
  }
  if (error) {
    return (
      <EmptyState
        title="Couldn't search AniList"
        actions={[{ label: "Retry", onPress: onRetry }]}
      />
    );
  }
  return (
    <EmptyState
      title="Nothing on AniList"
      description={
        params.q
          ? `No manga match “${params.q}”.`
          : "No manga match these filters."
      }
    />
  );
}
