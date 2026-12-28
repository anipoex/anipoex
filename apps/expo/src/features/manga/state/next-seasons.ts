import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { cache, client } from "@/graphql/client";
import { MediaStatus } from "@/graphql/types.generated";
import { ObservablePersist } from "@/state/observable-persist";
import {
  MangaDetailDocument,
  PrequelsDocument,
} from "../graphql/manga-detail.generated";
import {
  MangaMediaFragmentDoc,
  MangaPrequelsFragmentDoc,
} from "../graphql/manga-fragments.generated";
import { anilistIdOf, type MangaKey, mangaKey } from "../utils/manga-key";
import {
  type NextSeason,
  nextSeasons,
  SEQUEL_DEPTH,
} from "../utils/next-seasons";
import { dayOf } from "../utils/prequels";
import type { Listed } from "../utils/season-card";
import { isLive } from "../utils/source-exclusions";
import { exclusions$ } from "./exclusions";
import { queuedAdd } from "./pending-entries";
import { probes$ } from "./probes";
import { countedProbes, prequels$, seasonEnd } from "./season-offsets";

/**
 * What happened to a sequel, by AniList id: hidden by the user (no card, Home
 * row or notice), or announced by a notice (a later scan stays quiet).
 */
export const sequelMarks$ = observable<
  Record<string, { hiddenAt?: number; noticedAt?: number }>
>({});

/** Finished manga a scan asked AniList's detail of, once per device. */
const detailAsked$ = observable<Record<string, true>>({});

syncObservable(sequelMarks$, {
  persist: { name: "sequel-marks", plugin: ObservablePersist },
});
syncObservable(detailAsked$, {
  persist: { name: "sequel-details-asked", plugin: ObservablePersist },
});

export const hideSequel = (id: number) =>
  sequelMarks$[mangaKey("anilist", id)].hiddenAt.set(Date.now());

export const unhideSequel = (id: number) =>
  sequelMarks$[mangaKey("anilist", id)].hiddenAt.delete();

/** Tracked. */
export const isSequelHidden = (id: number) =>
  !!sequelMarks$[mangaKey("anilist", id)].hiddenAt.get();

/** Per manga and source, the furthest its loaded chapter list reached, this run. */
const shownLast$ = observable<Record<string, Record<string, number>>>({});

/** A list a screen loaded counts too: the probes can be older than it. */
export function showLast(key: MangaKey, sourceId: string, last: number) {
  const node = shownLast$[key][sourceId];
  if (last > (node.peek() ?? 0)) node.set(last);
}

/**
 * The last whole chapter the manga's sources reach in its own count, past its
 * end included, by their last scan alone: what a notice counts from. Tracked.
 */
export function probedLast(key: MangaKey) {
  const excluded = exclusions$[key].get() ?? {};
  const probes = countedProbes(key, probes$[key].get() ?? {});
  return Math.max(
    0,
    ...Object.entries(probes)
      .filter(([id, probe]) => probe.matched && !isLive(excluded[id]))
      .map(([, probe]) => probe.beyond ?? Math.floor(probe.latest)),
  );
}

/**
 * `probedLast` or a list loaded since: what sequels' cards and Home count
 * from. A notice doesn't, or one would announce chapters just seen. Tracked.
 */
export function sourceLast(key: MangaKey) {
  const excluded = exclusions$[key].get() ?? {};
  return Math.max(
    probedLast(key),
    ...Object.entries(shownLast$[key].get() ?? {})
      .filter(([id]) => !isLive(excluded[id]))
      .map(([, last]) => last),
  );
}

/** A manga's relations from the cache, older details' fewer fields included. */
export function cachedRelations(id: number) {
  const data = cache.readFragment({
    fragment: MangaPrequelsFragmentDoc,
    fragmentName: "MangaPrequels",
    id: cache.identify({ __typename: "Media", id }),
    returnPartialData: true,
  });
  return data?.relations ? data : undefined;
}

const cachedMedia = (id: number) =>
  cache.readFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    id: cache.identify({ __typename: "Media", id }),
    returnPartialData: true,
  });

/** On the list, or being added to it. */
export function cachedListed(id: number): Listed | undefined {
  const entry = cachedMedia(id)?.mediaListEntry;
  if (entry?.status)
    return { status: entry.status, progress: entry.progress ?? 0 };
  return undefined;
}

/** A finished manga's own start (ms), as its detail kept it. */
export function seasonStart(key: MangaKey) {
  const record = prequels$[key].peek();
  return Array.isArray(record) ? undefined : record?.start;
}

export interface SequelNotice {
  mangaId: number;
  sequelId: number;
  title: string;
  body: string;
  cover?: string;
}

/** The season a notice or Home suggests: chapters on a source, not on the list. */
export const suggested = (seasons: NextSeason[]) =>
  seasons.find(
    (s) =>
      s.count > 0 &&
      !cachedListed(s.node.id) &&
      !queuedAdd(s.node.id) &&
      !sequelMarks$[mangaKey("anilist", s.node.id)].hiddenAt.peek(),
  );

/** Notices to post, and where each scanned manga's own news ends. */
export interface SequelNews {
  notices: SequelNotice[];
  /** Every scanned manga with a known sequel: its news stops at its total. */
  ends: Map<MangaKey, number>;
}

const silently = <T>(request: Promise<{ data?: T }>) =>
  request.then(({ data }) => data).catch(() => undefined);

/**
 * A notice per finished manga whose sources run past its total into a sequel
 * not on the list, once per sequel. With `ask` (the app on screen), one call
 * asks for one missing detail (once per device) and a chain's missing links.
 */
export async function findSequelNotices(
  manga: { key: MangaKey; name: string }[],
  { ask = false } = {},
): Promise<SequelNews> {
  const notices: SequelNotice[] = [];
  const ends = new Map<MangaKey, number>();
  // A Reading scan passes every manga: a few requests per scan, never a burst.
  let details = ask ? 1 : 0;
  let links = ask ? SEQUEL_DEPTH - 1 : 0;
  for (const { key, name } of manga) {
    const mangaId = anilistIdOf(key);
    // Sequels are AniList's relations: other manga have none.
    if (mangaId === null) continue;
    const media = cachedMedia(mangaId);
    const total =
      media?.status === MediaStatus.Finished ? media.chapters : undefined;
    const end = seasonEnd(key) ?? total;
    if (!end) continue;
    const last = probedLast(key);
    if (last <= end) continue;
    let relations = cachedRelations(mangaId);
    let start = seasonStart(key);
    if (!relations) {
      if (!details || detailAsked$[key].peek()) continue;
      details--;
      const data = await silently(
        client.query({
          query: MangaDetailDocument,
          variables: { id: mangaId },
          context: { silent: true },
        }),
      );
      if (!data?.Media) continue;
      // Only an answer uses up the try: offline or refused, a later scan asks.
      detailAsked$[key].set(true);
      relations = data.Media;
      start ??= dayOf(data.Media.startDate);
    }
    let found = nextSeasons(relations, start, end, last, cachedRelations);
    while (found.missing && links) {
      links--;
      const data = await silently(
        client.query({
          query: PrequelsDocument,
          variables: { id: found.missing },
          context: { silent: true },
        }),
      );
      if (!data?.Media) break;
      found = nextSeasons(relations, start, end, last, cachedRelations);
    }
    if (!found.seasons.length) continue;
    ends.set(key, end);
    const season = suggested(found.seasons);
    if (
      !season ||
      sequelMarks$[mangaKey("anilist", season.node.id)].noticedAt.peek()
    )
      continue;
    notices.push({
      mangaId,
      sequelId: season.node.id,
      title: season.node.title?.userPreferred ?? name,
      body: `New season of ${name} · ${season.count} ${season.count === 1 ? "chapter" : "chapters"}`,
      cover: season.node.coverImage?.medium ?? undefined,
    });
  }
  return { notices, ends };
}

/** Marks the sequel noticed, as its notice posts. */
export const markNoticed = (sequelId: number) =>
  sequelMarks$[mangaKey("anilist", sequelId)].noticedAt.set(Date.now());
