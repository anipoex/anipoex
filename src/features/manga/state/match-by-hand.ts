import { mediaKey } from "../utils/msu";
import { isLive, unpinSource } from "../utils/source-exclusions";
import { readMatch, type Titles } from "../utils/source-match";
import { dropChapters } from "./chapters";
import { exclusions$, pins$ } from "./exclusions";
import { clearManual, type ManualMatch, setManual } from "./manual-matches";
import { selectSource, source$, storeMatch } from "./source";

const isChosen = (mangaId: number, sourceId: string) =>
  readMatch(source$[mangaId].peek())?.sourceId === sourceId;

/**
 * An excluded source stays excluded but loses its pin: the page corrects its
 * match, and the rescan that follows keeps or drops the exclusion.
 */
export function setMatchByHand(
  mangaId: number,
  source: { id: string; name: string },
  match: ManualMatch,
) {
  setManual(mangaId, source.id, match);
  const key = mediaKey(mangaId);
  if (isLive(exclusions$[key][source.id].peek()))
    pins$[key].set(unpinSource(pins$[key].peek() ?? {}, source.id, Date.now()));
  if (isChosen(mangaId, source.id))
    storeMatch(mangaId, source.id, {
      url: match.url,
      title: match.title,
      memo: match.memo,
    });
}

export async function removeMatchByHand(
  mangaId: number,
  source: { id: string; name: string },
  titles: Titles,
) {
  clearManual(mangaId, source.id);
  // Its chapters came from the manual page; a stored list would bring it back.
  dropChapters(mangaId, source.id);
  if (isChosen(mangaId, source.id)) await selectSource(mangaId, source, titles);
}
