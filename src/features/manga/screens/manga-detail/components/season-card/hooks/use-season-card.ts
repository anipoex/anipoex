import { skipToken, useFragment, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "@/components/ui/toast";
import { PrequelsDocument } from "@/features/manga/graphql/manga-detail.generated";
import {
  MangaMediaFragmentDoc,
  type MangaPrequelsFragment,
  MangaPrequelsFragmentDoc,
} from "@/features/manga/graphql/manga-fragments.generated";
import {
  cachedRelations,
  hideSequel,
  isSequelHidden,
  sourceLast,
  unhideSequel,
} from "@/features/manga/state/next-seasons";
import { isAdding } from "@/features/manga/state/planning-adds";
import { seasonEnd } from "@/features/manga/state/season-offsets";
import {
  type NextSeason,
  nextSeasons,
} from "@/features/manga/utils/next-seasons";
import { dayOf } from "@/features/manga/utils/prequels";
import {
  type SeasonCard,
  seasonCard,
} from "@/features/manga/utils/season-card";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { MediaListStatus } from "@/graphql/types.generated";

const NONE: NextSeason[] = [];

/**
 * The finished manga's sequels from its cached relations; a source past a
 * finished sequel's total too asks for that sequel's (cache first).
 */
export function useSeasonCard(manga: MangaDetail): SeasonCard | undefined {
  const { id } = manga;
  const end = useValue(() => seasonEnd(id));
  const last = useValue(() => sourceLast(id));
  const relations = useFragment({
    fragment: MangaPrequelsFragmentDoc,
    fragmentName: "MangaPrequels",
    from: { __typename: "Media", id },
  });
  // Older details lack a sequel's run and cover: read as unknown.
  const cached = relations.data as MangaPrequelsFragment;
  const start = dayOf(manga.startDate);
  // The link last found missing: asked for (cache first), the chain goes on.
  const [missing, setMissing] = useState<number>();
  const link = useQuery(
    PrequelsDocument,
    missing
      ? { variables: { id: missing }, context: { silent: true } }
      : skipToken,
  );
  const found = useMemo(() => {
    if (!(end && cached.relations)) return undefined;
    const asked = link.data?.Media;
    return nextSeasons(cached, start, end, last, (sequel) =>
      sequel === asked?.id ? asked : cachedRelations(sequel),
    );
  }, [cached, start, end, last, link.data]);
  useEffect(() => setMissing(found?.missing), [found?.missing]);
  const seasons = found?.seasons ?? NONE;
  const listed = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: seasons.map((s) => ({ __typename: "Media" as const, id: s.node.id })),
  });
  // Strings, so a mark elsewhere re-renders only when it changes these.
  const hidden = useValue(() =>
    seasons
      .filter((s) => isSequelHidden(s.node.id))
      .map((s) => s.node.id)
      .join(),
  );
  const adding = useValue(() =>
    seasons
      .filter((s) => isAdding(s.node.id))
      .map((s) => s.node.id)
      .join(),
  );
  return useMemo(() => {
    const entries = new Map(
      listed.data.map((media, i) => [
        seasons[i]?.node.id,
        media?.mediaListEntry,
      ]),
    );
    const gone = new Set(hidden.split(",").map(Number));
    const busy = new Set(adding.split(",").map(Number));
    return seasonCard(
      seasons,
      (sequel) => {
        const entry = entries.get(sequel);
        if (entry?.status)
          return { status: entry.status, progress: entry.progress ?? 0 };
        // Added offline, or on its way: Planning until AniList's entry lands.
        return busy.has(sequel)
          ? { status: MediaListStatus.Planning, progress: 0 }
          : undefined;
      },
      (sequel) => gone.has(sequel),
    );
  }, [seasons, listed.data, hidden, adding]);
}

/**
 * Hides the sequel's suggestion everywhere, with an Undo. `title`: named in
 * the toast, where it has the room (wide web).
 */
export function hideWithUndo(sequel: number, title?: string) {
  hideSequel(sequel);
  toast(`Hidden. ${title ?? "It"} stays under Next season.`, {
    action: { label: "Undo", onAction: () => unhideSequel(sequel) },
  });
}
