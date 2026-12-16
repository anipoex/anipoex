import type { MangaKey } from "../utils/manga-key";
import { isLive, unpinSource } from "../utils/source-exclusions";
import { readMatch, type Titles } from "../utils/source-match";
import { dropChapters } from "./chapters";
import { exclusions$, pins$ } from "./exclusions";
import { clearManual, type ManualMatch, setManual } from "./manual-matches";
import { selectSource, source$, storeMatch } from "./source";

const isChosen = (key: MangaKey, sourceId: string) =>
  readMatch(source$[key].peek())?.sourceId === sourceId;

/**
 * An excluded source stays excluded but loses its pin: the page corrects its
 * match, and the rescan that follows keeps or drops the exclusion.
 */
export function setMatchByHand(
  key: MangaKey,
  source: { id: string; name: string },
  match: ManualMatch,
) {
  setManual(key, source.id, match);
  if (isLive(exclusions$[key][source.id].peek()))
    pins$[key].set(unpinSource(pins$[key].peek() ?? {}, source.id, Date.now()));
  if (isChosen(key, source.id))
    storeMatch(key, source.id, {
      url: match.url,
      title: match.title,
      memo: match.memo,
    });
}

export async function removeMatchByHand(
  key: MangaKey,
  source: { id: string; name: string },
  titles: Titles,
) {
  clearManual(key, source.id);
  // Its chapters came from the manual page; a stored list would bring it back.
  dropChapters(key, source.id);
  if (isChosen(key, source.id)) await selectSource(key, source, titles);
}
