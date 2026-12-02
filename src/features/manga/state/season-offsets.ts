import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import type { SourceChapter } from "@/features/extensions";
import { ObservablePersist } from "@/state/observable-persist";
import { mediaKey, type ProbeMap, type ProviderProbe } from "../utils/msu";
import { pickMatch } from "../utils/source-match";
import { toChapters } from "../utils/to-chapters";

/** One prequel on AniList: its titles, chapters, start and end (ms). */
export interface Prequel {
  id: number;
  titles: string[];
  chapters: number;
  start?: number;
  end?: number;
}

/**
 * A manga's own start (ms) and chapter total once finished, and its prequels
 * nearest first, up to the first with no chapter total: a page numbering on
 * from that one can't be counted.
 */
export interface Season {
  start?: number;
  chapters?: number;
  prequels: Prequel[];
}

export const prequels$ = observable<Record<string, Season>>({});

/** Per manga and source, the chapters to take off its numbers, set by hand. */
export const chapterOffsets$ = observable<
  Record<string, Record<string, number>>
>({});

syncObservable(prequels$, {
  persist: { name: "prequels", plugin: ObservablePersist },
});
syncObservable(chapterOffsets$, {
  persist: { name: "chapter-offsets", plugin: ObservablePersist },
});

/** Calls `listener` with each manga whose offsets changed, not on load. */
export function onOffsetsChange(listener: (mangaKey: string) => void) {
  for (const offsets$ of [prequels$, chapterOffsets$])
    offsets$.onChange(({ changes, isFromPersist }) => {
      if (isFromPersist) return;
      const keys = changes.flatMap(({ path, valueAtPath }) =>
        path.length > 0
          ? [String(path[0])]
          : Object.keys((valueAtPath as object | undefined) ?? {}),
      );
      for (const key of new Set(keys)) listener(key);
    });
}

const versions = new Map<string, number>();
onOffsetsChange((key) => versions.set(key, (versions.get(key) ?? 0) + 1));

/**
 * Changes with the manga's offsets, so work that spans one (a scan) can tell
 * its numbers moved meanwhile.
 */
export const offsetsVersion = (mangaId: number) =>
  versions.get(mediaKey(mangaId)) ?? 0;

/**
 * Stores the manga's season when it changed; no prequels removes it.
 * `stoppedAt`: the prequel the chain stopped at for lacking a total, which a
 * stored chain that knows it keeps (another device's fresher detail).
 */
export function setPrequels(
  mangaId: number,
  season: Season,
  stoppedAt?: number,
) {
  const season$ = prequels$[mediaKey(mangaId)];
  const stored = seasonOf(season$.peek());
  const { prequels } = season;
  const known =
    stoppedAt !== undefined &&
    stored?.prequels[prequels.length]?.id === stoppedAt &&
    prequels.every((prequel, i) => prequel.id === stored.prequels[i].id);
  // A write of the same value would stamp a sync.
  if (known || JSON.stringify(stored) === JSON.stringify(season)) return;
  if (prequels.length > 0) season$.set(season);
  else season$.delete();
}

/** The stored season; the first build kept only the prequels. */
function seasonOf(record: Season | Prequel[] | undefined) {
  const season = Array.isArray(record) ? { prequels: record } : record;
  return Array.isArray(season?.prequels) && season.prequels.length > 0
    ? season
    : undefined;
}

/** The manga's prequels. Tracked. */
const prequelsOf = (mangaId: number) =>
  seasonOf(prequels$[mediaKey(mangaId)].get())?.prequels ?? [];

/** The prequels' titles to search by. Tracked. */
export const prequelTitles = (mangaId: number) =>
  prequelsOf(mangaId).flatMap(({ titles }) => titles);

/** Whether the manga has a prequel a page may number on from. Tracked. */
export const hasPrequels = (mangaId: number) => prequelsOf(mangaId).length > 0;

/**
 * Whether the source's offset can be changed: the manga has a prequel, or the
 * source an offset of its own. Tracked.
 */
export const offsetEditable = (mangaId: number, sourceId: string) =>
  hasPrequels(mangaId) ||
  chapterOffsets$[mediaKey(mangaId)][sourceId].get() !== undefined;

/** Whether the user set the source's offset. */
export const hasOwnOffset = (mangaId: number, sourceId: string) =>
  chapterOffsets$[mediaKey(mangaId)][sourceId].peek() !== undefined;

/** The offset the user set for the source; undefined goes back to automatic. */
export const setChapterOffset = (
  mangaId: number,
  sourceId: string,
  offset: number | undefined,
) => {
  const manga$ = chapterOffsets$[mediaKey(mangaId)];
  const own = manga$.peek() ?? {};
  if (offset !== undefined) manga$[sourceId].set(offset);
  else if (!(sourceId in own)) return;
  else if (Object.keys(own).length > 1) manga$[sourceId].delete();
  // No empty record to sync.
  else manga$.delete();
};

/** A page's lowest and highest whole chapter numbers, 1 and up. */
type Span = { lo: number; hi: number };

const spans = new WeakMap<SourceChapter[], Span | null>();

function spanOf(title: string, chapters: SourceChapter[]) {
  let span = spans.get(chapters);
  if (span !== undefined) return span;
  const numbers = toChapters(chapters, title)
    .map(({ number }) => Math.floor(number))
    .filter((number) => number >= 1);
  span = numbers.length
    ? { lo: Math.min(...numbers), hi: Math.max(...numbers) }
    : null;
  spans.set(chapters, span);
  return span;
}

/** Whether an offset leaves a page none of this season's chapters. */
export const onlyEarlier = (
  offset: number,
  title: string,
  chapters: SourceChapter[],
) => {
  const span = spanOf(title, chapters);
  return !!span && offset >= span.hi;
};

/**
 * The chapters this season should have by now: its total once finished,
 * else the time since it started at the pace of the nearest prequel's own run
 * (not the gap between them). None without those dates.
 */
function expectedChapters({ start, chapters, prequels }: Season) {
  if (chapters) return chapters;
  const [{ start: from, end, chapters: before }] = prequels;
  if (start === undefined || from === undefined || end === undefined) return;
  if (end <= from) return;
  return Math.max(1, ((Date.now() - start) * before) / (end - from));
}

/**
 * How much nearer the count a non-zero offset must leave a page than 0: a
 * running season's count is a guess, a finished one's total is exact.
 */
const MARGIN = { guessed: Math.log(1.5), exact: Math.log(1.1) };

/** A guessed count that even 1 misses by more than this much says nothing. */
const FAR = Math.log(3);

/** How near a prequel's total a page must end to be that prequel's alone. */
const NEAR = 0.05;

/** Why the automatic offset is what it is, for the offset sheet. */
export type OffsetReason =
  | "none"
  | "after"
  | "title"
  | "continues"
  | "prequel"
  | "restarts"
  | "unsure";

export interface AutoOffset {
  offset: number;
  reason: OffsetReason;
  /** The prequel whose total the offset is. */
  prequel?: string;
}

/**
 * The prequels' chapters a page numbers on from, from AniList's count and the
 * page's own numbers, whatever the page is called. With a count, the total
 * that leaves this season's chapters on the page nearest it, by a clear
 * margin over 0, or the prequel's page alone when the page ends at that
 * prequel's total and the count says so, or can't and the page carries that
 * prequel's title (an exact count still keeps a page nearer its own). With none, or a guessed one that fits nothing, a page that
 * starts past a total counts on from it, else its title may name the prequel
 * (not on a page short of the guess), else 0. Tracked.
 */
export function autoOffset(
  mangaId: number,
  title: string,
  chapters: SourceChapter[],
): AutoOffset {
  const season = seasonOf(prequels$[mediaKey(mangaId)].get());
  const span = spanOf(title, chapters);
  if (!season) return { offset: 0, reason: "none" };
  if (!span) return { offset: 0, reason: "restarts" };
  const { prequels } = season;
  let sum = 0;
  const totals = prequels.map((prequel) => (sum += prequel.chapters));
  const at = (i: number, reason: OffsetReason): AutoOffset => ({
    offset: totals[i],
    reason,
    prequel: prequels[i].titles[0],
  });
  const named = (i: number) =>
    pickMatch([{ title }], prequels[i].titles) !== null;
  const reached = totals.findIndex((total) => total >= span.hi);
  const endsThere = reached >= 0 && span.hi >= totals[reached] * (1 - NEAR);
  const expected = expectedChapters(season);
  if (expected !== undefined) {
    const exact = !!season.chapters;
    const miss = (offset: number) =>
      Math.abs(Math.log((span.hi - offset) / expected));
    let best = -1;
    let least = Number.POSITIVE_INFINITY;
    for (const [i, total] of totals.entries()) {
      // A total past the page's end leaves it nothing of this season.
      const fit =
        total < span.hi
          ? miss(total)
          : i === reached && endsThere
            ? Math.log(total / span.hi)
            : Number.POSITIVE_INFINITY;
      if (fit < least) [best, least] = [i, fit];
    }
    const zero = miss(0);
    if (best >= 0 && least + MARGIN[exact ? "exact" : "guessed"] < zero)
      return at(best, best === reached ? "prequel" : "continues");
    // The count can't tell this season from the prequel the page ends with;
    // an exact one still keeps a page that ends nearer its own total.
    if (
      endsThere &&
      named(reached) &&
      (!exact || Math.log(totals[reached] / span.hi) < zero)
    )
      return at(reached, "prequel");
    if (exact || zero <= FAR) return { offset: 0, reason: "restarts" };
  }
  // No count, or a guess that fits nothing: AniList can't tell.
  const past = totals.findLastIndex((total) => total < span.lo);
  if (past >= 0) return at(past, "after");
  // A page short of the guess may be a source behind, not the prequel.
  const titled =
    expected === undefined || span.hi > expected
      ? prequels.findIndex((_, i) => named(i))
      : -1;
  return titled >= 0 ? at(titled, "title") : { offset: 0, reason: "unsure" };
}

/** The user's offset for the source, else the automatic one. Tracked. */
export const chapterOffset = (
  mangaId: number,
  sourceId: string,
  title: string,
  chapters: SourceChapter[],
) => countWith(mangaId, sourceId, title, chapters).offset;

/**
 * The offset a probe of the page counts with, and whether it is automatic
 * and neither AniList nor the title could tell. Tracked.
 */
export function countWith(
  mangaId: number,
  sourceId: string,
  title: string,
  chapters: SourceChapter[],
): { offset: number; unsure?: true } {
  const own = chapterOffsets$[mediaKey(mangaId)][sourceId].get();
  if (own !== undefined) return { offset: own };
  const { offset, reason } = autoOffset(mangaId, title, chapters);
  return reason === "unsure" ? { offset, unsure: true } : { offset };
}

/**
 * Whether a probe's numbers are this season's as offsets stand. On a manga
 * with prequels, one counted by another build (no offset stored) or with
 * another offset than the user's own waits for a scan, as not checked yet.
 * Tracked.
 */
export function isCounted(
  key: string,
  sourceId: string,
  probe: ProviderProbe | undefined,
) {
  if (!probe?.matched || !seasonOf(prequels$[key].get())) return true;
  const own = chapterOffsets$[key][sourceId].get();
  return probe.offset !== undefined && (own ?? probe.offset) === probe.offset;
}

/**
 * The manga's probes that count (`isCounted`); the same map when all do.
 * Tracked.
 */
export function countedProbes(key: string, probes: ProbeMap) {
  const counted = Object.entries(probes).filter(([id, probe]) =>
    isCounted(key, id, probe),
  );
  // A page counted from 1 for want of a sign never beats one AniList placed.
  const placed = counted.some(([, probe]) => probe.matched && !probe.unsure);
  const kept = placed ? counted.filter(([, probe]) => !probe.unsure) : counted;
  return kept.length === Object.keys(probes).length
    ? probes
    : Object.fromEntries(kept);
}
