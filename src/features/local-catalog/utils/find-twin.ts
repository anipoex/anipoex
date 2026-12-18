import type { MangaSearchQuery } from "@/features/manga/graphql/manga-search.generated";
import { anilistTwin, sameTitle } from "@/features/manga/utils/anilist-twin";
import { type MangaKey, mangaKey } from "@/features/manga/utils/manga-key";
import type { Series } from "@/features/trackers/mangaupdates/mangaupdates";

type Hit = NonNullable<NonNullable<MangaSearchQuery["Page"]>["media"]>[number];
type Titles = (string | null | undefined)[];

/** The manga a new one may already be: yours, or one a tracker has. */
export type Twin =
  | { kind: "yours"; key: MangaKey; title: string }
  | { kind: "anilist" | "mangaupdates"; id: string; title: string };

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
 * The first match, in order: your own manga, AniList's top hit, then
 * MangaUpdates'. Reads only, and none offline; a site that fails is skipped.
 */
export async function findTwin(
  titles: Titles,
  {
    owned,
    online,
    anilist,
    mangaupdates,
    waitMs = WAIT_MS,
  }: {
    owned: Owned[];
    online: boolean;
    anilist: (search: string) => Promise<Hit[] | null | undefined>;
    /** Left out where MangaUpdates can't be reached (the browser build). */
    mangaupdates?: (search: string) => Promise<Series[]>;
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

  const top = await (
    mangaupdates && within(mangaupdates(search), waitMs)
  )?.then(
    (series) => series[0],
    () => undefined,
  );
  return top && sameTitle([top.title, ...top.synonyms], titles)
    ? { kind: "mangaupdates", id: top.id, title: top.title }
    : undefined;
}
