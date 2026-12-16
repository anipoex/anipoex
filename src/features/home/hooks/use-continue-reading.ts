import { useFragment } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useEffect } from "react";
import { MangaMediaFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import { probes$ } from "@/features/manga/state/probes";
import {
  type ReadingPosition,
  readingPositions$,
} from "@/features/manga/state/reading-positions";
import {
  chapterOffset,
  seasonEnd,
} from "@/features/manga/state/season-offsets";
import { source$ } from "@/features/manga/state/source";
import type { StoredChapters } from "@/features/manga/utils/chapter-storage";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import { latestChapterOf } from "@/features/manga/utils/latest-chapter";
import {
  anilistIdOf,
  mangaKey,
  parseMangaKey,
} from "@/features/manga/utils/manga-key";
import {
  readMatch,
  type SourceMatch,
} from "@/features/manga/utils/source-match";
import { client } from "@/graphql/client";
import { session$ } from "@/state/session";
import { type ContinueItem, continueItems } from "../utils/continue-items";

/**
 * Reading or Rereading mangas with a selected source and chapters past their
 * AniList progress, counted as the list's Unread filter does, or a chapter
 * being read.
 */
export function useContinueReading(): ContinueItem[] {
  // Only a matched page with its stored list or probe can continue: read these
  // alone, not every manga a source was ever picked for.
  const idsKey = useValue(() =>
    Object.keys(source$.get())
      .flatMap((raw) => {
        const key = parseMangaKey(raw);
        const id = key && anilistIdOf(key);
        return key && id ? [{ key, id }] : [];
      })
      .filter(({ key }) => {
        const match = readMatch(source$[key].get());
        if (!match?.manga) return false;
        const stored = chapters$[chaptersKey(key, match.sourceId)].get();
        return (
          stored?.manga.url === match.manga.url ||
          !!probes$[key][match.sourceId].matched.get()
        );
      })
      .map(({ id }) => id)
      .join(),
  );
  const ids = idsKey ? idsKey.split(",").map(Number) : [];

  // The list refresh keeps the whole list cached; ask only when it's missing (a
  // sign-in) and read it through fragments, so other entries re-render nothing.
  const userId = useValue(() => session$.user.get()?.id);
  useEffect(() => {
    if (userId == null) return;
    client
      .query({
        query: MangaListDocument,
        variables: wholeCollection(userId),
        fetchPolicy: "cache-first",
        context: { silent: true },
      })
      .catch(() => {});
  }, [userId]);
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: ids.map((id) => ({ __typename: "Media", id })),
  });
  const statuses: Record<number, string | undefined> = {};
  const progress: Record<number, number | undefined> = {};
  ids.forEach((id, i) => {
    statuses[id] = data[i]?.mediaListEntry?.status ?? undefined;
    progress[id] = data[i]?.mediaListEntry?.progress ?? undefined;
  });

  // A string, so a change to a list that moves no item re-renders nothing.
  const itemsKey = useValue(() => {
    const matches: Record<number, SourceMatch | undefined> = {};
    const stored: Record<number, StoredChapters | undefined> = {};
    const positions: Record<number, ReadingPosition | undefined> = {};
    const offsets: Record<number, number> = {};
    const ends: Record<number, number | undefined> = {};
    const lasts: Record<number, number | undefined> = {};
    for (const id of ids) {
      const key = mangaKey("anilist", id);
      positions[id] = readingPositions$[key].get();
      ends[id] = seasonEnd(key);
      const match = readMatch(source$[key].get());
      matches[id] = match;
      if (!match) continue;
      const list = chapters$[chaptersKey(key, match.sourceId)].get();
      stored[id] = list;
      lasts[id] = latestChapterOf(id, progress[id] ?? 0);
      if (list)
        offsets[id] = chapterOffset(
          key,
          match.sourceId,
          list.manga.title,
          list.chapters,
        );
    }
    return JSON.stringify(
      continueItems({
        matches,
        stored,
        statuses,
        progress,
        lasts,
        positions,
        offsets,
        ends,
      }),
    );
  });
  return JSON.parse(itemsKey) as ContinueItem[];
}
