import { EmptyState } from "@/components/blocks/empty-state";
import {
  narrowsRecommended,
  type SearchParams,
} from "@/features/manga/utils/search-params";
import { mangaupdates } from "@/features/trackers/definitions";

export function SearchEmpty({
  params,
  error,
  busy,
  onRetry,
  onSearchAll,
  onSearchOther,
  onAdd,
}: {
  params: SearchParams;
  error: boolean;
  /** The other site asked us to wait. */
  busy?: boolean;
  onRetry: () => void;
  /** Leaves the recommendations, keeping the text and filters. */
  onSearchAll: () => void;
  /** Searches the same text on MangaUpdates, where it can be reached. */
  onSearchOther?: () => void;
  /** Opens the form to add the manga by hand. */
  onAdd?: () => void;
}) {
  const add = onAdd ? [{ label: "Add manually", onPress: onAdd }] : [];
  if (params.source) {
    if (!params.q)
      return (
        <EmptyState
          title={`Search ${mangaupdates.name}`}
          description={
            params.link
              ? "Type a title to find its series."
              : "Type a title to find manga AniList doesn't have."
          }
        />
      );
    if (error)
      return (
        <EmptyState
          title={
            busy
              ? `${mangaupdates.name} is busy`
              : `Couldn't search ${mangaupdates.name}`
          }
          description={busy ? "Try again in a minute." : undefined}
          actions={[{ label: "Retry", onPress: onRetry }]}
        />
      );
    return (
      <EmptyState
        title={`Nothing on ${mangaupdates.name}`}
        description={`No series match “${params.q}”.`}
        actions={add}
      />
    );
  }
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
      actions={
        params.q
          ? [
              ...(onSearchOther
                ? [
                    {
                      label: `Search ${mangaupdates.name}`,
                      onPress: onSearchOther,
                    },
                  ]
                : []),
              ...add,
            ]
          : undefined
      }
    />
  );
}
