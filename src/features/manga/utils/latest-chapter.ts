import { hasSource, installed$ } from "@/features/extensions";
import { chapters$, chaptersKey } from "@/features/manga/state/chapters";
import { exclusions$ } from "@/features/manga/state/exclusions";
import { probes$ } from "@/features/manga/state/probes";
import {
  countedProbes,
  isCounted,
} from "@/features/manga/state/season-offsets";
import { isDeselected, source$ } from "@/features/manga/state/source";
import { bestLatest, chaptersAhead } from "@/features/manga/utils/best-source";
import { mediaKey, type ProviderProbe } from "@/features/manga/utils/msu";
import { reachOf } from "@/features/manga/utils/source-classify";
import { readMatch } from "@/features/manga/utils/source-match";
import { listRun } from "@/features/manga/utils/to-chapters";

/**
 * The chosen source's latest chapter number; with nothing chosen, the best
 * readable source's (a scan's picks stay on its device, its probes sync).
 * With `read`, only as far as it can be read in order from it (`reachOf`), as
 * the +N counts. Undefined with no match. Reads with `get()`, so it tracks
 * inside a computed.
 */
export function latestChapterOf(
  mangaId: number,
  read?: number,
): number | undefined {
  // Its probe first: in memory, it follows a source change at once; the
  // stored list only when no probe matched.
  const key = mediaKey(mangaId);
  const stored = source$[mangaId].get();
  const match = readMatch(stored);
  if (isDeselected(stored)) return undefined;
  if (!match)
    return bestLatest(
      exclusions$[key].get() ?? {},
      countedProbes(key, probes$[key].get() ?? {}),
      read,
    );
  if (!match.manga) return undefined;
  const probe = probes$[key][match.sourceId].get();
  // Counted with an offset that no longer stands: unknown until a scan.
  if (!isCounted(key, match.sourceId, probe)) return undefined;
  const inOrder = (p: Pick<ProviderProbe, "latest" | "gaps">) =>
    read === undefined ? p.latest : reachOf(p, read);
  if (probe?.matched) return inOrder(probe);
  const entry = chapters$[chaptersKey(mangaId, match.sourceId)].get();
  if (entry?.manga.url !== match.manga.url) return undefined;
  return inOrder(listRun(entry.chapters));
}

/** How a spoken label says `chaptersAheadOf`, when above 0. */
export const aheadLabel = (ahead: number) =>
  `another source has ${ahead} more chapter${ahead > 1 ? "s" : ""}`;

/**
 * `chaptersAhead` for the chosen source, installed sources only; 0 with nothing
 * chosen. Tracks like `latestChapterOf`.
 */
export function chaptersAheadOf(mangaId: number, read: number): number {
  const match = readMatch(source$[mangaId].get());
  const latest = latestChapterOf(mangaId, read);
  if (!match || latest === undefined) return 0;
  const key = mediaKey(mangaId);
  const probes = countedProbes(key, probes$[key].get() ?? {});
  const installed = installed$.get();
  const sources = Object.keys(probes)
    .filter((id) => hasSource(installed, id))
    .map((id) => ({ id, name: id }));
  return chaptersAhead(
    sources,
    match.sourceId,
    latest,
    read,
    exclusions$[key].get() ?? {},
    probes,
  );
}
