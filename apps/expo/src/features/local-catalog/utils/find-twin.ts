import type { MangaSearchQuery } from "@/features/manga/graphql/manga-search.generated";
import { anilistTwin, sameTitle } from "@/features/manga/utils/anilist-twin";
import { type MangaKey, mangaKey } from "@/features/manga/utils/manga-key";
import type { Series, TrackerId } from "@/features/trackers/tracker";

type Hit = NonNullable<NonNullable<MangaSearchQuery["Page"]>["media"]>[number];
type Titles = (string | null | undefined)[];

/** The manga a new one may already be: yours, or one a tracker has. */
export type Twin =
  | { kind: "yours"; key: MangaKey; title: string }
  | { kind: "anilist" | TrackerId; id: string; title: string };

/** A manga in your lists, by its titles. */
export type Owned = { key: MangaKey; title: string; titles: Titles };

/** A site slower than this is skipped: Save shouldn't wait on it. */
const WAIT_MS = 8000;

const within = <T>(read: Promise<T>, ms: number) =>
  Promise.race([
    read,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms),
    ),
  ]);

/**
 * The first match, in order: your own manga, AniList's top hit, then each
 * other site's. Reads only, and none offline; a site that fails is skipped.
 */
export async function findTwin(
  titles: Titles,
  {
    owned,
    online,
    anilist,
    sites = [],
    waitMs = WAIT_MS,
  }: {
    owned: Owned[];
    online: boolean;
    anilist: (search: string) => Promise<Hit[] | null | undefined>;
    /** The trackers in reach. */
    sites?: { id: TrackerId; search: (search: string) => Promise<Series[]> }[];
    waitMs?: number;
  },
): Promise<Twin | undefined> {
  const mine = owned.find((manga) => sameTitle(manga.titles, titles));
  if (mine) return { kind: "yours", key: mine.key, title: mine.title };
  const search = titles.find(Boolean);
  if (!online || !search) return undefined;

  const hit = await within(anilist(search), waitMs).then(
    (hits) => anilistTwin(hits, titles),
    () => undefined,
  );
  if (hit) {
    const title = hit.title?.userPreferred ?? search;
    return hit.mediaListEntry
      ? { kind: "yours", key: mangaKey("anilist", hit.id), title }
      : { kind: "anilist", id: String(hit.id), title };
  }

  for (const site of sites) {
    const top = await within(site.search(search), waitMs).then(
      (series) => series[0],
      () => undefined,
    );
    if (top && sameTitle([top.title, ...top.synonyms], titles))
      return { kind: site.id, id: top.id, title: top.title };
  }
  return undefined;
}
