import { baseLang } from "@/features/extensions/utils/languages";
import type { ProbeMap } from "./msu";
import { reachOf } from "./source-classify";

/** What ranks sources besides their probes. */
export interface PickPrefs {
  /** The reader's progress: a gap past it stops a source's run. */
  read: number;
  /** Sources whose site served a Cloudflare challenge: they load slower. */
  challenged: Record<string, number>;
  /** Base languages, preferred first. */
  languages: string[];
}

type Ranked = { id: string; name: string; lang?: string };

/** `reachOf` the source's probe; -1 when it has none. */
export const reach = (probes: ProbeMap, id: string, read: number) =>
  probes[id] ? reachOf(probes[id], read) : -1;

const newest = (probes: ProbeMap, id: string) =>
  Math.floor(probes[id]?.latest ?? -1);

// A source with chapters past its reach skips one: it loses a tie.
const skips = (probes: ProbeMap, id: string, read: number) =>
  reach(probes, id, read) < newest(probes, id);

const languageRank = ({ lang }: Ranked, languages: string[]) => {
  const index = lang ? languages.indexOf(baseLang(lang)) : -1;
  return index < 0 ? languages.length : index;
};

/**
 * Most new chapters readable in order first; on a tie, a source with no gap,
 * then the newest chapter (a number the series itself skips leaves a gap in
 * every source), then one with no Cloudflare check, then the preferred
 * language, then the name.
 */
export const compareSources = (
  a: Ranked,
  b: Ranked,
  probes: ProbeMap,
  prefs: PickPrefs,
) =>
  reach(probes, b.id, prefs.read) - reach(probes, a.id, prefs.read) ||
  Number(skips(probes, a.id, prefs.read)) -
    Number(skips(probes, b.id, prefs.read)) ||
  newest(probes, b.id) - newest(probes, a.id) ||
  Number(a.id in prefs.challenged) - Number(b.id in prefs.challenged) ||
  languageRank(a, prefs.languages) - languageRank(b, prefs.languages) ||
  a.name.localeCompare(b.name);
