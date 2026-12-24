import { batch, type Observable, observable, observe } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import {
  downloaded$,
  downloadQueue$,
} from "@/features/downloads/state/download-queue";
import { refreshDownloaded } from "@/features/downloads/state/downloaded";
import {
  pauseDownload,
  startDownloads,
} from "@/features/downloads/state/run-downloads";
import { currentStore } from "@/features/downloads/utils/current-store";
import { isMoving } from "@/features/downloads/utils/move-downloads";
import {
  dropChapters,
  readChapters,
  setChapters,
} from "@/features/manga/state/chapters";
import { exclusions$, pins$ } from "@/features/manga/state/exclusions";
import { manualMatches$ } from "@/features/manga/state/manual-matches";
import { sequelMarks$ } from "@/features/manga/state/next-seasons";
import { probes$ } from "@/features/manga/state/probes";
import { readingPositions$ } from "@/features/manga/state/reading-positions";
import {
  chapterOffsets$,
  prequels$,
} from "@/features/manga/state/season-offsets";
import { seenReach$ } from "@/features/manga/state/seen-reach";
import { source$ } from "@/features/manga/state/source";
import { readMatch } from "@/features/manga/utils/source-match";
import { moveSend } from "@/features/trackers/mangaupdates/state/sends";
import { moveLink } from "@/features/trackers/state/links";
import { ObservablePersist } from "@/state/observable-persist";
import { noop } from "@/utils/utils";
import {
  type Move,
  movedPath,
  movedQueue,
  movedRecord,
  movesOf,
} from "../utils/move-data";
import { localCatalog$, setLocalDocs } from "./local-catalog";

type Table = Observable<Record<string, unknown>>;

/** Every per-manga table, whether it syncs, and whether it's per source. */
const TABLES: [Table, synced: boolean, nested: boolean][] = [
  [source$ as Table, true, false],
  [prequels$ as Table, true, false],
  [readingPositions$ as Table, true, false],
  [sequelMarks$ as Table, true, false],
  [manualMatches$ as Table, true, true],
  [chapterOffsets$ as Table, true, true],
  [exclusions$ as Table, true, true],
  [pins$ as Table, true, true],
  [probes$ as Table, true, true],
  [seenReach$ as Table, false, false],
];

/** The sources the manga has anything from, read before its records move. */
function sourcesOf(from: string) {
  const ids = new Set<string>();
  const match = readMatch(source$[from].peek());
  if (match) ids.add(match.sourceId);
  for (const [table, , nested] of TABLES)
    if (nested)
      for (const id of Object.keys(table[from].peek() ?? {})) ids.add(id);
  for (const key of Object.keys(downloaded$.peek()))
    if (key.startsWith(`${from}/`)) ids.add(key.slice(from.length + 1));
  return ids;
}

/**
 * Takes `from`'s records, chapter lists, queued downloads and files to `to`,
 * keeping what `to` has. Synced tables move only on the device that moved it:
 * elsewhere a stale copy would beat the mover's newer one.
 */
export async function moveMangaData({ from, to }: Move, synced: boolean) {
  // Moved files would miss a folder move's listing, made before them.
  if (isMoving()) throw new Error("Downloads are moving");
  const sources = sourcesOf(from);
  const running = Object.values(downloadQueue$.peek()).filter(
    (e) => e.manga.key === from && e.state === "running",
  );
  for (const entry of running) pauseDownload(entry.key);
  batch(() => {
    for (const [table, isSynced, nested] of TABLES) {
      if (isSynced && !synced) continue;
      const value = table[from].peek();
      if (value === undefined) continue;
      table[to].set(movedRecord(value, table[to].peek(), nested) as never);
      table[from].delete();
    }
    const queue = downloadQueue$.peek();
    const moved = movedQueue(queue, downloaded$.peek(), from, to);
    for (const [old, entry] of moved) {
      downloadQueue$[old].delete();
      if (!entry) continue;
      const wasRunning = running.some((e) => e.key === old);
      downloadQueue$[entry.key].set(
        wasRunning ? { ...entry, state: "queued" } : entry,
      );
    }
  });
  if (running.length) startDownloads();
  for (const id of sources) {
    const old = await readChapters(from, id);
    if (!old) continue;
    if (!(await readChapters(to, id))) setChapters(to, id, old);
    dropChapters(from, id);
  }
  const store = currentStore();
  if (!store) return;
  // shortcut: a copy and a remove per file, as no store can rename a folder;
  // one that fails (a cloud placeholder) stays under the old name.
  for (const path of await store.listAll()) {
    const next = movedPath(path, from, to);
    if (!next) continue;
    try {
      await store.put(next, await store.get(path));
      await store.remove(path);
    } catch {}
  }
  for (const id of sources) {
    await refreshDownloaded(from, id, store).catch(noop);
    await refreshDownloaded(to, id, store).catch(noop);
  }
}

/** The moves this device has carried its data for, by old key. Device only. */
const carried$ = observable<Record<string, true>>({});

syncObservable(carried$, {
  persist: { name: "moved-manga", plugin: ObservablePersist },
});

const started = new Set<string>();
let queue = Promise.resolve();

function carry(move: Move, synced: boolean) {
  started.add(move.from);
  queue = queue
    .then(() => moveMangaData(move, synced))
    .then(() => carried$[move.from].set(true))
    .catch(noop);
  return queue;
}

/**
 * Writes `docs` (a move of `move`) and carries all its data here, synced
 * tables included: call it from the device that makes the move.
 */
export function commitMove(
  move: Move,
  docs: Parameters<typeof setLocalDocs>[0],
) {
  started.add(move.from);
  moveLink(move, "mangaupdates", () => setLocalDocs(docs));
  moveSend(move);
  return carry(move, true);
}

// A move made here or brought by a sync: each device carries its own data once.
observe(() => {
  const docs = localCatalog$.docs.get();
  if (!docs) return;
  const moves = movesOf(docs.catalog, docs.progress);
  const live = new Set(moves.map((m) => m.from));
  for (const from of Object.keys(carried$.peek()))
    if (!live.has(from as Move["from"])) carried$[from].delete();
  for (const move of moves) {
    if (carried$[move.from].peek() || started.has(move.from)) continue;
    moveSend(move);
    void carry(move, false);
  }
});
