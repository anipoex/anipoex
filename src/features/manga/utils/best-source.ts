import { compareSources, type PickPrefs, reach } from "./compare-sources";
import type { ProbeMap } from "./msu";
import { type Excluded, isLive } from "./source-exclusions";
import type { SourceMatch } from "./source-match";
import { isSuspicious } from "./suspicious";

type PickSource = { id: string; name: string; lang?: string };

export function readableSources<S extends PickSource>(
  sources: S[],
  excluded: Excluded,
  probes: ProbeMap,
): S[] {
  return sources.filter((s) => {
    const probe = probes[s.id];
    return (
      probe?.matched &&
      !probe.errored &&
      !isLive(excluded[s.id]) &&
      !isSuspicious(s.id, sources, excluded, probes)
    );
  });
}

export function bestSource(
  sources: PickSource[],
  excluded: Excluded,
  probes: ProbeMap,
  prefs: PickPrefs,
): string | undefined {
  return readableSources(sources, excluded, probes).sort((a, b) =>
    compareSources(a, b, probes, prefs),
  )[0]?.id;
}

/**
 * The +N a manga shows when nothing is chosen. With `read`, as far as each
 * source can be read in order from it.
 */
export function bestLatest(
  excluded: Excluded,
  probes: ProbeMap,
  read?: number,
): number | undefined {
  const sources = Object.keys(probes).map((id) => ({ id, name: id }));
  const latest = readableSources(sources, excluded, probes).map((s) =>
    read === undefined ? probes[s.id].latest : reach(probes, s.id, read),
  );
  return latest.length ? Math.max(...latest) : undefined;
}

export function otherSources<S extends PickSource>(
  sources: S[],
  selectedId: string,
  read: number,
  excluded: Excluded,
  probes: ProbeMap,
): S[] {
  return readableSources(sources, excluded, probes)
    .filter((s) => s.id !== selectedId)
    .sort(
      (a, b) =>
        reach(probes, b.id, read) - reach(probes, a.id, read) ||
        probes[b.id].latest - probes[a.id].latest,
    );
}

/**
 * Read in order past `latest` and `read`; 0 under one whole chapter, as sources
 * number differently (140.5 against 140).
 */
export function chaptersAhead(
  sources: PickSource[],
  selectedId: string,
  latest: number,
  read: number,
  excluded: Excluded,
  probes: ProbeMap,
): number {
  const best = otherSources(sources, selectedId, read, excluded, probes)[0];
  const from = Math.max(latest, read);
  return best
    ? Math.max(0, Math.floor(reach(probes, best.id, read) - from))
    : 0;
}

/**
 * Over a pick made by hand, only when `best` reaches further past `read`, never
 * on a tie-break.
 */
export function nextAutoPick(
  match: SourceMatch | undefined,
  best: string | undefined,
  autoPick: boolean,
  probes: ProbeMap,
  read: number,
): string | undefined {
  if (!autoPick || !best) return undefined;
  if (!match) return best;
  if (match.sourceId === best) return undefined;
  if (match.auto) return best;
  const own = probes[match.sourceId];
  // A failed read says nothing about how far the chosen source runs.
  if (!own?.matched || own.errored) return undefined;
  return reach(probes, best, read) > reach(probes, match.sourceId, read)
    ? best
    : undefined;
}
