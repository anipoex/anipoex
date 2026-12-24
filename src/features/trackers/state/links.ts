import {
  localCatalog$,
  setLocalDocs,
} from "@/features/local-catalog/state/local-catalog";
import { linkEntry, linkManga } from "@/features/local-catalog/utils/link";
import { confirmedMatch } from "@/features/local-catalog/utils/move";
import {
  anilistIdOf,
  keyParts,
  type MangaKey,
  type MangaSource,
} from "@/features/manga/utils/manga-key";
import { trackers } from "../registry";
import { trackerLinks$ } from "./tracker-links";

/** The manga's series on `site`, wherever its link is kept. Tracked. */
export function linkOf(key: MangaKey, site: MangaSource): string | undefined {
  if (anilistIdOf(key) != null) return trackerLinks$[key][site].get();
  const { source, id } = keyParts(key);
  if (source === site) return id;
  const docs = localCatalog$.docs.get();
  return docs && confirmedMatch(docs, key, site);
}

/** Links the manga to `series` on `site`; null unlinks it. */
export function setLink(
  key: MangaKey,
  site: MangaSource,
  series: string | null,
) {
  if (anilistIdOf(key) != null) {
    if (series === null) trackerLinks$[key][site].delete();
    else trackerLinks$[key][site].set(series);
    return;
  }
  const { source, id } = keyParts(key);
  const docs = localCatalog$.docs.peek();
  const next =
    !docs || source === site
      ? undefined
      : source === "local"
        ? linkManga(docs, id, site, series, Date.now())
        : linkEntry(docs, key, site, series, Date.now());
  if (!next) throw new Error(`Can't link ${key}`);
  setLocalDocs(next);
}

/** Runs `move`, then links the manga's new key as the old one was. */
export function moveLinks(
  { from, to }: { from: MangaKey; to: MangaKey },
  move: () => void,
) {
  // Read first: the move takes the old key's links with it.
  const links = trackers.map(({ id }) => ({ id, series: linkOf(from, id) }));
  move();
  for (const { id, series } of links)
    if (series && !linkOf(to, id)) setLink(to, id, series);
}
