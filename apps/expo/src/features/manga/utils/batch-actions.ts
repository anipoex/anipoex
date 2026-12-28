import type { ToastVariant } from "@/components/ui/toast";
import { chapterToQueued } from "@/features/downloads/utils/download-actions";
import type { DownloadMenuArgs } from "@/features/downloads/utils/download-menu";
import {
  type DownloadPick,
  pickChapters,
  preferredScanlator,
} from "@/features/downloads/utils/pick-chapters";
import type { MediaListStatus } from "@/graphql/types.generated";
import type { PendingEntry } from "../state/pending-entries";
import type { MangaEntry } from "./to-entries";

type Queued = ReturnType<typeof chapterToQueued>;

/** What a batch Download queues, and the manga it had to skip. */
export interface DownloadPlan {
  items: Queued[];
  /** Picked manga with no chosen source. */
  noSource: number;
  /** With a source but no chapter list stored yet: opened once, they load it. */
  noList: number;
}

/** Each picked manga's chapters for `pick`, as the card's Download rows pick. */
export function planDownloads(
  entries: MangaEntry[],
  pick: DownloadPick,
  argsOf: (entry: MangaEntry) => DownloadMenuArgs | undefined,
): DownloadPlan {
  const plan: DownloadPlan = { items: [], noSource: 0, noList: 0 };
  for (const entry of entries) {
    const args = argsOf(entry);
    if (!args) plan.noSource++;
    else if (!args.chapters.length) plan.noList++;
    else {
      const { chapters, progress, downloadedHashes, manga, source } = args;
      const scanlator = preferredScanlator(
        chapters,
        progress,
        downloadedHashes,
      );
      for (const chapter of pickChapters(
        chapters,
        pick,
        progress,
        downloadedHashes,
        scanlator,
      ))
        plan.items.push(chapterToQueued(manga, source, chapter));
    }
  }
  return plan;
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** One toast for a batch Download: what was queued, then what was skipped. */
export function downloadSummary(queued: number, plan: DownloadPlan) {
  return [
    queued ? `Downloading ${plural(queued, "chapter")}` : "Nothing to download",
    plan.noSource &&
      `${plural(plan.noSource, "manga", "manga")} without a source`,
    plan.noList && `${plural(plan.noList, "manga", "manga")} to open first`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export type BatchTally = { sent: number; failed: number; left: number };

/** Where a batch's entries stand: out of the queue is sent, an error failed. */
export function batchTally(
  ids: number[],
  pending: Record<number, { error?: string } | undefined>,
): BatchTally {
  let failed = 0;
  let left = 0;
  for (const id of ids) {
    if (pending[id]?.error) failed++;
    else if (pending[id]) left++;
  }
  return { sent: ids.length - failed - left, failed, left };
}

/** "Saved" and its noun, for a batch's outcome. */
export type BatchWords = { done: string; one: string; many?: string };

/** The toast a batch ends on; `online` says why the rest still wait. */
export function batchOutcome(
  { sent, failed, left }: BatchTally,
  words: BatchWords,
  online: boolean,
): { label: string; variant: Exclude<ToastVariant, "progress"> } {
  const total = sent + failed + left;
  const verb = words.done.toLowerCase();
  if (sent === total)
    return {
      label: `${words.done} ${plural(total, words.one, words.many)}`,
      variant: "success",
    };
  if (left === total && !online)
    return {
      label: `${plural(total, "change")} kept on this device · ${total === 1 ? "it goes" : "they go"} out when you're online`,
      variant: "info",
    };
  const label = [
    sent && `${words.done} ${sent} of ${total}`,
    failed && `${failed} couldn't be ${verb}`,
    left &&
      `${left} ${left === 1 ? "goes" : "go"} out ${online ? "in a minute or so" : "when you're back online"}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return { label, variant: failed ? "error" : "warning" };
}

/**
 * An entry's status and lists with its queued change over AniList's: a batch
 * shows only once sent, so the next one must build on what's still queued.
 */
export function queuedMembership(
  known: { status?: MediaListStatus; lists: string[] } | undefined,
  pending: PendingEntry | undefined,
) {
  if (pending?.remove) return { status: undefined, lists: [] };
  return {
    status: pending?.edits?.status ?? known?.status,
    lists: pending?.edits?.customLists ?? known?.lists ?? [],
  };
}

/** Every downloaded chapter of the picked manga, by manga and source. */
export function planDeletes(
  ids: number[],
  downloaded: Record<string, Record<string, unknown> | undefined>,
) {
  const wanted = new Set(ids.map(String));
  const groups = Object.entries(downloaded).flatMap(([key, files]) => {
    const [mangaId, sourceId] = key.split("/");
    const hashes = Object.keys(files ?? {});
    return wanted.has(mangaId) && sourceId && hashes.length
      ? [{ mangaId: Number(mangaId), sourceId, hashes }]
      : [];
  });
  return {
    groups,
    chapters: groups.reduce((n, g) => n + g.hashes.length, 0),
    manga: new Set(groups.map((g) => g.mangaId)).size,
  };
}

/** A manga's custom lists after a batch adds it to `name` or takes it out. */
export function withList(lists: string[], name: string, on: boolean) {
  const has = lists.includes(name);
  if (has === on) return undefined;
  return on ? [...lists, name] : lists.filter((l) => l !== name);
}

/** Runs `edit` on each key in turn: how many changed, how many failed. */
export async function editAll<K>(
  keys: K[],
  edit: (key: K) => Promise<boolean>,
) {
  let changed = 0;
  let failed = 0;
  for (const key of keys) {
    try {
      if (await edit(key)) changed++;
    } catch {
      failed++;
    }
  }
  return { changed, failed };
}

/** What a batch's local saves say: what failed, and a local-only outcome. */
export function localOutcome(
  { changed, failed }: { changed: number; failed: number },
  words: BatchWords,
) {
  return {
    failure: failed
      ? `Couldn't save ${plural(failed, "manga", "manga")} on this device`
      : undefined,
    saved: changed
      ? `${words.done} ${plural(changed, words.one, words.many)}`
      : undefined,
  };
}
