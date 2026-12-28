import { observable } from "@legendapp/state";
import { toast } from "@/components/ui/toast";
import {
  installed$,
  installedLoaded$,
  refreshInstalled,
  toSources,
  withChosen,
} from "@/features/extensions";
import { client } from "@/graphql/client";
import { MediaListStatus } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { settings$ } from "@/state/settings";
import { MangaListDocument } from "../graphql/manga-list.generated";
import { readableSources } from "../utils/best-source";
import { localCatalog } from "../utils/catalog";
import {
  type LibraryEntry,
  libraryStatus,
  runLibrary,
  scanOrder,
} from "../utils/library-run";
import type { MangaKey } from "../utils/manga-key";
import { AUTO_RECHECK_DAYS, RECENT_SCAN_MS } from "../utils/msu";
import {
  askToNotifyNewChapters,
  prepareNewChapterPosts,
} from "../utils/new-chapter-notifications";
import { startLibraryActivity } from "../utils/scan-activity";
import { unreadInOrder } from "../utils/source-classify";
import { readMatch, searchTitles } from "../utils/source-match";
import { entryKey, type MangaEntry, toEntries } from "../utils/to-entries";
import { exclusions$ } from "./exclusions";
import { manualTitles } from "./manual-matches";
import { readNewChapters } from "./new-chapters";
import { probes$, scanSources, stopScanAll, undoPick } from "./probes";
import {
  endRun,
  fillQueue,
  queueRetry,
  readingQueue,
  readingQueue$,
  readingRun$,
  settle,
} from "./reading-queue";
import { countedProbes, prequelTitles } from "./season-offsets";
import { source$ } from "./source";

const DAY_MS = 86_400_000;

/** The installed sources a scan of the manga reads, its pick kept among them. */
function sourcesOf(key: MangaKey) {
  const installed = installed$.peek();
  const keep = readMatch(source$[key].peek())?.sourceId;
  return {
    keep,
    sources: withChosen(
      toSources(installed),
      toSources(installed, { all: true }),
      keep,
    ),
  };
}

/**
 * Scans one manga's sources from where no sheet is open (a card's menu),
 * skipping what the Reading scan skips unless `everything`.
 */
export async function scanManga(
  media: MangaEntry,
  read: number,
  { everything = false } = {},
) {
  if (!network$.online.peek()) {
    toast("You're offline");
    return;
  }
  // Unpersisted: the list can be the first screen to scan.
  if (!installedLoaded$.peek()) await refreshInstalled();
  if (!installed$.peek().length) {
    toast("No sources installed");
    return;
  }
  const key = entryKey(media);
  const { keep, sources } = sourcesOf(key);
  const result = await scanSources({
    key,
    sources,
    titles: searchTitles(media, manualTitles(key), prequelTitles(key)),
    read: () => read,
    keep,
    name: media.title?.userPreferred ?? undefined,
    cover: media.coverImage?.medium ?? undefined,
    announce: true,
    freshFor: everything ? undefined : RECENT_SCAN_MS,
    missFor: everything ? undefined : AUTO_RECHECK_DAYS * DAY_MS,
  });
  if (result.recent) toast("Checked recently");
}

/** The local catalog's manga in Reading, scanned beside AniList's. */
const localReading = () =>
  localCatalog
    .list()
    .filter((m) => m.media.mediaListEntry?.status === MediaListStatus.Current)
    .map((m) => m.media);

/** Whether the Reading scan runs, list loading included; not persisted. */
export const libraryScan$ = observable(false);

let stopped = false;
/** The current run; bumped as one ends, so a scan still landing writes nothing. */
let runId = 0;
/** The run's sources skipped as slow, id to name; a retry takes one out. */
let skipped = new Map<string, string>();
/** The run's manga by id, for a retry to queue again. */
let entries = new Map<MangaKey, LibraryEntry>();
/** Where each manga's news starts, for the run's manga whose scan found some. */
let grown = new Map<MangaKey, number>();

/** Stops the Reading scan: the manga in progress at once, then the rest. */
export function stopReadingScan() {
  stopped = true;
  for (const m of Object.values(readingQueue$.peek()))
    if (m.state === "running") stopScanAll(m.key);
}

/**
 * Reads a slow source again, with no time limit, for each manga it was left
 * out of: they go last in the queue.
 */
export function retrySkipped(sourceId: string) {
  const missed = readingRun$.skipped[sourceId].peek();
  if (!missed || stopped) return;
  skipped.delete(sourceId);
  readingRun$.skipped[sourceId].delete();
  for (const key of missed.keys) {
    const entry = entries.get(key);
    if (entry) queueRetry(entry, sourceId);
  }
}

export function retryAllSkipped() {
  for (const id of Object.keys(readingRun$.skipped.peek() ?? {}))
    retrySkipped(id);
}

/** Adds the manga to the ones the slow source was left out of. */
function missed(sourceId: string, key: MangaKey) {
  const skipped$ = readingRun$.skipped[sourceId];
  const keys = skipped$.keys.peek();
  if (keys?.includes(key)) return;
  if (keys) skipped$.keys.push(key);
  else
    skipped$.set({
      name: skipped.get(sourceId) ?? sourceId,
      keys: [key],
    });
}

/**
 * Scans Reading, or the `entries` given, stalest first. Unless `everything`, it
 * skips sources probed within the hour or with no match within the week.
 */
export async function scanReading({
  everything = false,
  entries: given,
}: {
  everything?: boolean;
  entries?: MangaEntry[];
} = {}) {
  // Set before the list loads, so a second tap during the query is dropped too.
  if (libraryScan$.peek()) return;
  if (!network$.online.peek()) {
    toast("You're offline");
    return;
  }
  libraryScan$.set(true);
  askToNotifyNewChapters();
  stopped = false;
  const run = ++runId;
  try {
    const userId = session$.user.peek()?.id;
    const result =
      given || userId == null
        ? { data: undefined }
        : await client
            .query({
              query: MangaListDocument,
              variables: { userId, status: MediaListStatus.Current },
              fetchPolicy: "cache-first",
            })
            // The error link has toasted it.
            .catch(() => null);
    if (!result) return;
    const media = new Map(
      (given ?? [...toEntries(result.data), ...localReading()]).map((m) => [
        entryKey(m),
        m,
      ]),
    );
    if (!media.size) {
      toast("No manga in Reading");
      return;
    }
    const ordered = scanOrder(
      [...media.values()].map((m) => ({
        key: entryKey(m),
        name: m.title?.userPreferred ?? "",
        cover: m.coverImage?.medium ?? undefined,
        read: m.mediaListEntry?.progress ?? 0,
      })),
      probes$.peek(),
    );
    const total = ordered.length;
    // Unpersisted: a scan from the list may run before a screen loaded it.
    if (!installedLoaded$.peek()) await refreshInstalled();
    // A Stop tapped while the list loaded: nothing ran, so nothing to report.
    if (stopped) return;
    if (!installed$.peek().length) {
      toast("No sources installed");
      return;
    }

    skipped = new Map();
    entries = new Map(ordered.map((e) => [e.key, e]));
    grown = new Map();
    fillQueue(ordered);
    // A read past this is stopped, and its source skipped for the rest of the run.
    const slowAfter = settings$.sources.slowSkip.peek() * 1000;
    const { summary, picks } = await runLibrary({
      queue: readingQueue,
      skipped,
      scan: (entry, activity) => {
        const { key } = entry;
        const { keep, sources } = sourcesOf(key);
        // A retry reads its sources whatever their last read or speed.
        const limits = !entry.only && !everything;
        return scanSources({
          key,
          sources,
          titles: searchTitles(
            media.get(key) ?? {},
            manualTitles(key),
            prequelTitles(key),
          ),
          read: () => entry.read,
          keep,
          only: entry.only,
          name: entry.name,
          cover: entry.cover,
          activity,
          freshFor: limits ? RECENT_SCAN_MS : undefined,
          missFor: limits ? AUTO_RECHECK_DAYS * DAY_MS : undefined,
          slow:
            slowAfter && !entry.only
              ? {
                  after: slowAfter,
                  skipped,
                  missed: (id) => {
                    if (run === runId) missed(id, key);
                  },
                }
              : undefined,
        })
          .then((result) => {
            if (run === runId && result.grew !== undefined)
              grown.set(key, result.grew);
            return result;
          })
          .finally(() => {
            if (run === runId) settle(entry.id);
          });
      },
      // Any source the manga can be read from counts, not only the one picked:
      // a manga with no pick, or a pick behind, still has new chapters.
      unread: (entry) => {
        const { key } = entry;
        const probes = countedProbes(key, probes$[key].peek() ?? {});
        const readable = readableSources(
          sourcesOf(key).sources,
          exclusions$[key].peek() ?? {},
          probes,
        );
        const n = Math.max(
          0,
          ...readable.map((s) => unreadInOrder(probes[s.id], entry.read)),
        );
        if (n > 0 && run === runId) readingRun$.withNew[key].set(true);
        return n;
      },
      activity: startLibraryActivity({
        total,
        onStop: stopReadingScan,
        // Only what this run found: a manga skipped as checked recently, or
        // whose chapters an earlier scan found, posts nothing.
        notifyNew: async () => {
          const list = await Promise.all(
            [...grown].flatMap(([key, since]) => {
              const e = entries.get(key);
              return e
                ? readNewChapters(
                    { key, name: e.name, cover: e.cover, read: e.read },
                    since,
                    sourcesOf(key).sources,
                    countedProbes(key, probes$[key].peek() ?? {}),
                  )
                : [];
            }),
          );
          return prepareNewChapterPosts(
            list.filter((m) => m !== undefined),
            {
              scanned: [...entries.values()].map((e) => ({
                key: e.key,
                name: e.name,
              })),
            },
          );
        },
      }),
      stopped: () => stopped,
    });

    toast(
      libraryStatus(summary),
      picks.length
        ? {
            action: {
              label: "Undo picks",
              onAction: () => {
                for (const p of picks) undoPick(p.key, p);
              },
            },
          }
        : undefined,
    );
  } finally {
    runId++;
    endRun();
    libraryScan$.set(false);
  }
}
