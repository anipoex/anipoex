import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useEffect, useMemo, useState } from "react";
import type { MangaPrequelsFragment } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaPrequelsFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { MangaListDocument } from "@/features/manga/graphql/manga-list.generated";
import {
  cachedRelations,
  isSequelHidden,
  seasonStart,
  sourceLast,
} from "@/features/manga/state/next-seasons";
import { isAdding } from "@/features/manga/state/planning-adds";
import { seasonEnd } from "@/features/manga/state/season-offsets";
import { wholeCollection } from "@/features/manga/utils/file-entry";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { nextSeasons } from "@/features/manga/utils/next-seasons";
import { MediaStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";

const NO_IDS: number[] = [];

/** A card's values: primitives, so a memo card redraws only when they change. */
export interface NewSeason {
  id: number;
  title: string;
  cover?: string;
  /** Its chapters the sources carry. */
  count: number;
  /** The finished manga whose sources run on into it. */
  after: { id: number; title: string };
}

/**
 * Sequels of finished manga on the list that their sources run on into,
 * not on the list nor hidden: from the cache alone, no request.
 */
export function useNewSeasons(): NewSeason[] {
  const userId = useValue(() => session$.user.get()?.id);
  const list = useQuery(
    MangaListDocument,
    userId == null
      ? skipToken
      : {
          variables: wholeCollection(userId),
          fetchPolicy: "cache-only",
        },
  );
  const { finished, listed } = useMemo(() => {
    const entries =
      list.data?.MediaListCollection?.lists?.flatMap(
        (group) => group?.entries ?? [],
      ) ?? [];
    return {
      finished: entries.flatMap((entry) => {
        const media = entry?.media;
        return media?.status === MediaStatus.Finished && media.chapters
          ? [{ id: media.id, chapters: media.chapters }]
          : [];
      }),
      // The listed manga's titles, by id: what each card follows on from.
      listed: new Map(
        entries.map((entry) => [
          entry?.media?.id,
          entry?.media?.title?.userPreferred ?? "",
        ]),
      ),
    };
  }, [list.data]);
  // Each one past its end as "id:end:last", so a scan re-renders only on news.
  const past = useValue(() =>
    finished
      .flatMap(({ id, chapters }) => {
        const key = mangaKey("anilist", id);
        const end = seasonEnd(key) ?? chapters;
        const last = sourceLast(key);
        return last > end ? [`${id}:${end}:${last}`] : [];
      })
      .join(),
  );
  const candidates = useMemo(
    () =>
      past
        ? past.split(",").map((key) => {
            const [id, end, last] = key.split(":").map(Number);
            return { id, end, last };
          })
        : [],
    [past],
  );
  const relations = useFragment({
    fragment: MangaPrequelsFragmentDoc,
    fragmentName: "MangaPrequels",
    from: candidates.map(({ id }) => ({ __typename: "Media" as const, id })),
  });
  // Links of a chain not in the cache yet, watched: a scan or a detail asks.
  const [missing, setMissing] = useState(NO_IDS);
  const links = useFragment({
    fragment: MangaPrequelsFragmentDoc,
    fragmentName: "MangaPrequels",
    from: missing.map((id) => ({ __typename: "Media" as const, id })),
  });
  const chains = useMemo(() => {
    const known = new Map(
      missing.map((id, i) => [id, links.data[i] as MangaPrequelsFragment]),
    );
    const relationsOf = (id: number) =>
      known.get(id)?.relations ? known.get(id) : cachedRelations(id);
    return candidates.flatMap(({ id, end, last }, i) => {
      const cached = relations.data[i] as MangaPrequelsFragment | undefined;
      if (!cached?.relations) return [];
      const found = nextSeasons(
        cached,
        seasonStart(mangaKey("anilist", id)),
        end,
        last,
        relationsOf,
      );
      return [{ after: id, ...found }];
    });
  }, [candidates, relations.data, missing, links.data]);
  const missingKey = chains.flatMap((c) => c.missing ?? []).join();
  useEffect(
    () => setMissing(missingKey ? missingKey.split(",").map(Number) : NO_IDS),
    [missingKey],
  );
  // Hidden or being added, filtered before each chain's pick: a hidden
  // season 2 leaves a season 3 to suggest.
  const gone = useValue(() =>
    chains
      .flatMap((c) => c.seasons)
      .filter(({ node }) => isSequelHidden(node.id) || isAdding(node.id))
      .map(({ node }) => node.id)
      .join(),
  );
  return useMemo(() => {
    const out = new Set(gone.split(",").map(Number));
    const seen = new Set<number>();
    return chains.flatMap(({ seasons, after }) => {
      const season = seasons.find(
        (s) => s.count > 0 && !listed.has(s.node.id) && !out.has(s.node.id),
      );
      if (!season || seen.has(season.node.id)) return [];
      const { node, count } = season;
      seen.add(node.id);
      return [
        {
          id: node.id,
          title: node.title?.userPreferred ?? "",
          cover: node.coverImage?.medium ?? undefined,
          count,
          after: { id: after, title: listed.get(after) ?? "" },
        },
      ];
    });
  }, [chains, gone, listed]);
}
