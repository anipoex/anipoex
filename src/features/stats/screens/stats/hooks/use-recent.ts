import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { MANGA_STATUSES } from "@/features/manga/constants";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { updatedLabel } from "../../../utils/reading-stats";
import { TONES } from "../utils";

const COUNT = 5;

/**
 * The five entries updated last, from the whole list the Manga tab and the
 * list refresh keep cached: no request while it's there.
 */
export function useRecent() {
  const userId = useValue(() => session$.user.get()?.id);
  const { data, error, refetch } = useQuery(
    MangaListDocument,
    userId == null
      ? skipToken
      : { variables: wholeCollection(userId), context: { silent: true } },
  );
  const entries = (data?.MediaListCollection?.lists ?? [])
    // Custom lists repeat entries their status already holds
    .flatMap((list) => (list?.isCustomList ? [] : (list?.entries ?? [])))
    .flatMap((entry) => (entry?.media && entry.status ? [entry] : []))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .slice(0, COUNT);
  // Titles and covers are @nonreactive in the list: read them from the cache
  const { data: media } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: entries.map((entry) => ({
      __typename: "Media" as const,
      id: entry.media?.id ?? 0,
    })),
  });

  const retry = () => void refetch();
  if (!data) return { rows: undefined, failed: !!error, retry };
  const now = Date.now();
  const rows = entries.map((entry, i) => {
    const status = entry.status as MediaListStatus;
    const updated = entry.updatedAt
      ? updatedLabel(entry.updatedAt, now)
      : undefined;
    const title = media[i]?.title?.userPreferred ?? "";
    const detail = [
      entry.progress ? `Ch. ${entry.progress}` : undefined,
      updated?.short,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: entry.media?.id ?? 0,
      title,
      cover: media[i]?.coverImage?.medium ?? undefined,
      color: media[i]?.coverImage?.color ?? undefined,
      detail,
      status: MANGA_STATUSES[status],
      tone: TONES[status],
      spoken: [
        title,
        MANGA_STATUSES[status],
        entry.progress && `chapter ${entry.progress}`,
        updated?.spoken,
      ]
        .filter(Boolean)
        .join(", "),
    };
  });
  return { rows, failed: false, retry };
}

export type RecentRow = NonNullable<
  ReturnType<typeof useRecent>["rows"]
>[number];
