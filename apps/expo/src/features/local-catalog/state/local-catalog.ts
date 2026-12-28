import {
  ObservableHint,
  type OpaqueObject,
  observable,
} from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { SyncError } from "@/features/sync/utils/github";
import { ObservablePersist } from "@/state/observable-persist";
import { parseCatalog, parseProgress } from "../utils/files";
import { type CatalogDocs, syncCatalogGist } from "../utils/gist";

const running = new Map<"pull" | "push", Promise<void>>();
/** The one push that runs after the running one, shared by every call. */
let pushAgain: Promise<void> | undefined;
// Fast Refresh leaves the old copy of this module running: both share the
// lock and the run id, bumped by a reset so an outlived run writes nothing.
const shared = globalThis as {
  __localCatalogLock?: Promise<void>;
  __localCatalogRun?: number;
};
const runId = () => shared.__localCatalogRun ?? 0;

export const NEWER_FORMAT =
  "The local catalog was written by a newer app. Update to sync it.";

/** The gist to sync with and the GitHub token that reaches it. */
export interface GistAccess {
  token: string;
  gistId: string;
}

/**
 * The device's copy of the shared catalog, read whole: opaque, so Legend
 * keeps no node per entry field. Read it as `docs.get()?.catalog`.
 */
export const localCatalog$ = observable({
  docs: undefined as OpaqueObject<CatalogDocs> | undefined,
  etag: undefined as string | undefined,
  /** The gist's description, as last read. */
  name: undefined as string | undefined,
  /** The device has changes the gist doesn't. */
  dirty: false,
  /** The gist's files a newer app's format wrote, which aren't sent to. */
  newer: [] as string[],
  /** When GitHub said to try again, in epoch ms. */
  retryAt: undefined as number | undefined,
  /** When a sync last landed, for the status line. */
  lastSync: undefined as number | undefined,
  /** The last sync's failure; cleared by the next one that lands. */
  error: undefined as { kind: SyncError["kind"]; message: string } | undefined,
});

syncObservable(localCatalog$, {
  persist: {
    name: "local-catalog",
    plugin: ObservablePersist,
    transform: {
      load: (value?: { docs?: CatalogDocs; newer?: string[]; etag?: string }) =>
        value && {
          ...value,
          docs: value.docs && ObservableHint.opaque(value.docs),
          // An update may now know the newer format: read whole once, past a 304.
          newer: [],
          etag: value.newer?.length ? undefined : value.etag,
        },
    },
  },
});

const emptyDocs = (): CatalogDocs => ({
  catalog: parseCatalog(""),
  progress: parseProgress(""),
  seen: {},
});

const editListeners = new Set<() => void>();

/** Calls `listener` after each change made on this device. */
export function onLocalEdit(listener: () => void) {
  editListeners.add(listener);
  return () => void editListeners.delete(listener);
}

/** Keeps a change made on this device; the next push sends it. */
export function setLocalDocs(docs: Pick<CatalogDocs, "catalog" | "progress">) {
  const seen = localCatalog$.docs.peek()?.seen ?? {};
  localCatalog$.assign({
    docs: ObservableHint.opaque({ ...docs, seen }),
    dirty: true,
  });
  for (const listener of editListeners) listener();
}

/** Forgets the device's copy, as when the gist is unbound. */
export function resetLocalCatalog() {
  shared.__localCatalogRun = runId() + 1;
  running.clear();
  pushAgain = undefined;
  localCatalog$.set({
    docs: undefined,
    etag: undefined,
    name: undefined,
    dirty: false,
    newer: [],
    retryAt: undefined,
    lastSync: undefined,
    error: undefined,
  });
}

function locked(kind: "pull" | "push", run: () => Promise<void>) {
  const task = (shared.__localCatalogLock ?? Promise.resolve()).then(run);
  shared.__localCatalogLock = task.catch(() => {});
  const done = task.finally(() => {
    if (running.get(kind) === done) running.delete(kind);
  });
  running.set(kind, done);
  return done;
}

/** `run` is the run id when called: a reset while it waited for the lock wins. */
async function sync(access: GistAccess, write: boolean, run: number) {
  if (run !== runId()) return;
  if ((localCatalog$.retryAt.peek() ?? 0) > Date.now()) return;
  const before = localCatalog$.docs.peek();
  try {
    const synced = await syncCatalogGist({
      ...access,
      local: before ?? emptyDocs(),
      // A copy from before the name was kept reads it once, whole.
      etag:
        localCatalog$.name.peek() === undefined
          ? undefined
          : localCatalog$.etag.peek(),
      write,
    });
    // A reset or a change here meanwhile wins; the next push merges again.
    if (!synced || run !== runId() || localCatalog$.docs.peek() !== before)
      return;
    const { etag, dirty, name, newer, ...docs } = synced;
    localCatalog$.assign({
      docs: ObservableHint.opaque(docs),
      etag: etag ?? undefined,
      name,
      newer,
      // A read keeps the device's edits unsent but adds none: what the merge
      // differs in (a removal elsewhere the file can't mark) isn't sent back.
      dirty: write ? dirty : before !== undefined && localCatalog$.dirty.peek(),
    });
  } catch (error) {
    if (error instanceof SyncError && error.retryAt && run === runId())
      localCatalog$.retryAt.set(error.retryAt);
    throw error;
  }
}

/** Reads the gist into the device's copy; a pull already running is shared. */
export function pull(access: GistAccess): Promise<void> {
  const run = runId();
  return running.get("pull") ?? locked("pull", () => sync(access, false, run));
}

/** Sends the device's changes, if any, after a push already running. */
export function push(access: GistAccess): Promise<void> {
  const run = runId();
  // The running push may have read the docs before a newer change.
  const pending = running.get("push");
  if (pending) {
    pushAgain ??= pending
      .catch(() => {})
      .then(() => {
        pushAgain = undefined;
        if (run === runId()) return push(access);
      });
    return pushAgain;
  }
  return locked("push", async () => {
    if (localCatalog$.dirty.peek()) await sync(access, true, run);
  });
}

/** Whether a read of the gist is running, for Settings; not persisted. */
export const catalogReading$ = observable(false);

/** Reads the gist, sends what changed here, and keeps how it went. */
export async function syncCatalog(access: GistAccess) {
  const run = runId();
  // While GitHub asks to wait, nothing is read: keep its reason as is.
  if ((localCatalog$.retryAt.peek() ?? 0) > Date.now()) return;
  catalogReading$.set(true);
  try {
    // A push reads the gist fresh too.
    await (localCatalog$.dirty.peek() ? push : pull)(access);
    if (run === runId())
      localCatalog$.assign({ lastSync: Date.now(), error: undefined });
  } catch (error) {
    if (run !== runId()) return;
    localCatalog$.error.set({
      kind: error instanceof SyncError ? error.kind : "other",
      message: error instanceof Error ? error.message : String(error),
    });
  } finally {
    catalogReading$.set(false);
  }
}
