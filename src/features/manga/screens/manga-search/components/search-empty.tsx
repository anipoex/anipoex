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
}: {
  params: SearchParams;
  error: boolean;
  onRetry: () => void;
}) {
  if (params.recommended) {
    if (error) {
      return (
        <EmptyState
          title="Couldn't load recommendations"
          actions={[{ label: "Retry", onPress: onRetry }]}
        />
      );
    }
    return narrowsRecommended(params) ? (
      <EmptyState
        title="No recommendations match"
        description={
          params.q
            ? `None match “${params.q}”. Try other words or filters.`
            : "Try other filters, or turn them off."
        }
      />
    ) : (
      <EmptyState
        title="Nothing to suggest yet"
        description="Read a few chapters and suggestions show up here."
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
