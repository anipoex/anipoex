import type { MangaKey } from "../utils/manga-key";
import { isLive } from "../utils/source-exclusions";
import type { Titles } from "../utils/source-match";
import { readMatch } from "../utils/source-match";
import { matchesByTitle } from "../utils/title-matches";
import { dropChapters } from "./chapters";
import { exclusions$, pins$ } from "./exclusions";
import { clearManual, readManual } from "./manual-matches";
import { setMatchByHand } from "./match-by-hand";
import { probes$, recordProbe, scanning$, stopScan } from "./probes";
import { source$ } from "./source";
import { stopTitleSearch, titleSearch$ } from "./title-search";

type SourceOf = (sourceId: string) => { id: string; name: string };

// Pages taken by title that the user undid, per manga and source: never taken
// again this session. Not persisted.
const declined = new Set<string>();
const declineKey = (key: MangaKey, sourceId: string, url: string) =>
  `${key}\n${sourceId}\n${url}`;

/** Returns the sources taken; a source never loses a match it already has. */
export function takeByTitle(
  key: MangaKey,
  titles: Titles,
  sourceOf: SourceOf,
  ids?: string[],
): string[] {
  const found = matchesByTitle(
    titleSearch$[key].peek() ?? {},
    titles.all,
    (id) =>
      (ids !== undefined && !ids.includes(id)) ||
      !!scanning$[key][id].peek() ||
      !!readManual(key, id) ||
      !!probes$[key][id].peek()?.matched ||
      (isLive(exclusions$[key][id].peek()) && isLive(pins$[key][id].peek())),
  ).filter(
    ({ sourceId, manga }) =>
      !declined.has(declineKey(key, sourceId, manga.url)),
  );
  for (const { sourceId, manga } of found) {
    setMatchByHand(key, sourceOf(sourceId), {
      url: manga.url,
      title: manga.title,
      thumbnailUrl: manga.thumbnailUrl,
      memo: manga.memo,
      by: "title",
    });
    // Settled: its results leave the search, the user's other rows stay.
    stopTitleSearch(key, sourceId);
  }
  return found.map(({ sourceId }) => sourceId);
}

/**
 * For good this session, without searching again: a search would take it back
 * through the title that taught it.
 */
export function forgetByTitle(
  key: MangaKey,
  sourceId: string,
  sourceOf: SourceOf,
) {
  const taken = readManual(key, sourceId);
  if (taken?.by !== "title") return;
  declined.add(declineKey(key, sourceId, taken.url));
  stopScan(key, sourceId);
  clearManual(key, sourceId);
  dropChapters(key, sourceId);
  // A chosen source stays chosen, as searched with nothing matched.
  const chosen = readMatch(source$[key].peek());
  if (chosen?.sourceId === sourceId)
    source$[key].set({
      sourceId,
      manga: null,
      ...(chosen.auto && { auto: true as const }),
    });
  recordProbe(key, sourceOf(sourceId), "no-match");
}
