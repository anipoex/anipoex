import { readableSources } from "../utils/best-source";
import type { MangaKey } from "../utils/manga-key";
import type { ProbeMap } from "../utils/msu";
import { type NewChapters, newRange } from "../utils/new-chapters";
import type { Source } from "../utils/source";
import { reachOf } from "../utils/source-classify";
import { readChapters } from "./chapters";
import { exclusions$ } from "./exclusions";
import { chapterOffset } from "./season-offsets";

/** The readable source that reaches furthest past `read`, in order. */
export function furthestReach(
  key: MangaKey,
  read: number,
  sources: Source[],
  probes: ProbeMap,
): { id: string; reach: number } | undefined {
  const readable = readableSources(
    sources,
    exclusions$[key].peek() ?? {},
    probes,
  ).map((s) => ({ id: s.id, reach: reachOf(probes[s.id], read) }));
  return readable.reduce<(typeof readable)[number] | undefined>(
    (top, s) => (!top || s.reach > top.reach ? s : top),
    undefined,
  );
}

/**
 * The chapters a scan found past `since` (the reach before it, or the
 * reader's progress), from the furthest source; none for a manga not started.
 */
export async function readNewChapters(
  {
    read,
    ...manga
  }: { key: MangaKey; name: string; cover?: string; read: number },
  since: number,
  sources: Source[],
  probes: ProbeMap,
): Promise<NewChapters | undefined> {
  if (read === 0) return undefined;
  const best = furthestReach(manga.key, read, sources, probes);
  if (!best || best.reach <= since) return undefined;
  // Only the furthest source's chapters are read: they date the notification.
  const stored = await readChapters(manga.key, best.id);
  const offset = stored
    ? chapterOffset(manga.key, best.id, stored.manga.title, stored.chapters)
    : 0;
  const range = newRange(since, best.reach, stored?.chapters, offset);
  return range && { ...manga, ...range };
}
