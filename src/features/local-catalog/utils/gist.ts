import {
  fetchGist,
  fileText,
  type Gist,
  github,
  SyncError,
} from "@/features/sync/utils/github";
import {
  CATALOG_FILE,
  type CatalogDoc,
  type CatalogEntry,
  newerFiles,
  PROGRESS_FILE,
  type ProgressDoc,
  parseCatalog,
  parseProgress,
  patchCatalog,
  serializeProgress,
  type Tombstone,
} from "./files";
import {
  editedHere,
  mergeCatalog,
  mergeProgress,
  type Seen,
  sameProgress,
  seenOf,
} from "./merge";

type Fetch = typeof fetch;

const isJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/** The device's copy of the gist's two files. */
export interface CatalogDocs {
  catalog: CatalogDoc;
  progress: ProgressDoc;
  seen: Seen;
}

export interface SyncedDocs extends CatalogDocs {
  etag: string | null;
  /** The gist's description, as GitHub lists it. */
  name: string;
  /** The device has changes the gist doesn't. */
  dirty: boolean;
  /** The gist's files a newer app's format wrote: read, never written. */
  newer: string[];
}

/** A gist with a catalog file, as the user's list of gists names it. */
export interface CatalogGist {
  id: string;
  description: string;
  /** In epoch ms. */
  updatedAt: number;
}

/** Rounds of writing again over a write that landed in between. */
const MAX_ROUNDS = 3;

type Docs = Pick<CatalogDocs, "catalog" | "progress">;
type Row = CatalogEntry | Tombstone;

/** The rows of `edits` that `catalog`, the merge, kept as they are. */
const kept = (edits: Row[], catalog: CatalogDoc) => {
  const rows = new Set<Row>(catalog.manga);
  return edits.filter((e) => rows.has(e));
};

/**
 * `seen` after reading `read`: its stamps, and the last read stamps of
 * entries still here that it lacks, so an empty read doesn't make every
 * entry look added here.
 */
const nextSeen = (catalog: CatalogDoc, seen: Seen, read: CatalogDoc): Seen => ({
  ...Object.fromEntries(
    catalog.manga.flatMap((e) => (e.id in seen ? [[e.id, seen[e.id]]] : [])),
  ),
  ...seenOf(read),
});

/**
 * PATCHes the progress file when it differs from the gist's, and `edits`
 * into the gist's catalog text, `catalogText`. A PATCH has no precondition,
 * so it can replace a version another app wrote after `base` was read: any
 * found in the history is merged in and written again. Hands back the merged
 * docs and the catalog last sent; after the last round they may be unsent,
 * which the read after it marks dirty.
 * @see https://docs.github.com/en/rest/gists/gists#get-a-gist-revision
 */
async function sendFiles({
  token,
  gistId,
  docs,
  remote,
  edits,
  catalogText,
  base,
  now,
  fetchFn,
}: {
  token: string;
  gistId: string;
  docs: Docs;
  remote: ProgressDoc;
  edits: Row[];
  catalogText: string;
  base: string | undefined;
  now: number;
  fetchFn?: Fetch;
}) {
  let sent = docs;
  let since = base;
  let theirs = catalogText;
  let written: string | undefined;
  let versionsSeen: Seen = {};
  for (let round = 1; ; round++) {
    const files: Record<string, { content: string }> = {};
    // What the gist's catalog was just before this write, as far as we know.
    const before = written ?? theirs;
    // A version in between can be a newer app's format too.
    const newer = newerFiles(parseCatalog(theirs), sent.progress);
    if (edits.length > 0 && !newer.includes(CATALOG_FILE)) {
      written = patchCatalog(theirs, edits, now);
      files[CATALOG_FILE] = { content: written };
    }
    if (!sameProgress(sent.progress, remote) && !newer.includes(PROGRESS_FILE))
      files[PROGRESS_FILE] = { content: serializeProgress(sent.progress) };
    const done = () => ({ docs: sent, written, versionsSeen });
    if (Object.keys(files).length === 0) return done();
    const patched = await github<Gist>(
      `/gists/${gistId}`,
      token,
      { method: "PATCH", body: JSON.stringify({ files }) },
      fetchFn,
    );
    const versions = patched.history?.map((h) => h.version) ?? [];
    // shortcut: the history lists 30 versions; past that the gap isn't found.
    const end = since ? versions.indexOf(since) : -1;
    const between = end > 1 ? versions.slice(1, end).reverse() : [];
    const merged = await mergeVersions(between, sent, now, {
      token,
      gistId,
      fetchFn,
    });
    versionsSeen = { ...versionsSeen, ...merged.seen };
    // Our catalog replaced theirs only when we sent one over a changed one.
    const replaced =
      CATALOG_FILE in files &&
      merged.catalogText !== undefined &&
      merged.catalogText !== before;
    if (!replaced && sameProgress(merged.progress, sent.progress))
      return done();
    // The base for the next write: theirs, if ours replaced it; else the
    // gist's catalog now, ours or one a version wrote over an untouched file.
    if (replaced && merged.catalogText !== undefined)
      theirs = merged.catalogText;
    else if (CATALOG_FILE in files && written !== undefined) theirs = written;
    else if (merged.catalogText !== undefined) theirs = merged.catalogText;
    const next = {
      catalog: merged.catalog,
      progress: { ...merged.progress, updatedAt: docs.progress.updatedAt },
    };
    if (round === MAX_ROUNDS) return { docs: next, written, versionsSeen };
    sent = next;
    edits = kept(edits, merged.catalog);
    since = versions[0];
  }
}

/**
 * `docs` with the gist's `versions` merged in, oldest first: their entries
 * join ours, and each keeps the progress of the manga it added. Also the
 * newest catalog text among them. A version that fails to load ends it.
 */
async function mergeVersions(
  versions: string[],
  docs: Docs,
  now: number,
  {
    token,
    gistId,
    fetchFn,
  }: { token: string; gistId: string; fetchFn?: Fetch },
) {
  let { catalog, progress } = docs;
  let catalogText: string | undefined;
  let seen: Seen = {};
  for (const version of versions) {
    try {
      const { files } = await github<Gist>(
        `/gists/${gistId}/${version}`,
        token,
        {},
        fetchFn,
      );
      const read = async (name: string) => {
        const file = files[name];
        const text = file && (await fileText(file, fetchFn));
        return text && isJson(text) ? text : "";
      };
      const text = await read(CATALOG_FILE);
      if (text) catalogText = text;
      const theirs = parseCatalog(text);
      // An entry a version adds and a later one drops stays in the docs; its
      // stamp in `seen` lets the read after the write drop it again.
      catalog = mergeCatalog(catalog, theirs, {}, now);
      seen = { ...seen, ...seenOf(theirs) };
      const progressText = await read(PROGRESS_FILE);
      if (progressText)
        progress = mergeProgress(
          progress,
          parseProgress(progressText),
          catalog,
          now,
        );
    } catch {
      break;
    }
  }
  return { catalog, progress, catalogText, seen };
}

/** The user's gists that hold a catalog file. */
export async function findCatalogGists(token: string, fetchFn?: Fetch) {
  const found: CatalogGist[] = [];
  for (let page = 1; ; page++) {
    const gists = await github<(Gist & { updated_at?: string })[]>(
      `/gists?per_page=100&page=${page}`,
      token,
      {},
      fetchFn,
    );
    for (const gist of gists) {
      if (CATALOG_FILE in gist.files)
        found.push({
          id: gist.id,
          description: gist.description ?? "",
          updatedAt: Date.parse(gist.updated_at ?? "") || 0,
        });
    }
    if (gists.length < 100) return found;
  }
}

/**
 * Reads the gist and merges `local` into it; with `write`, sends the progress
 * file when it changed and reads again. Undefined when unchanged since `etag`.
 */
export async function syncCatalogGist({
  token,
  gistId,
  local,
  etag,
  write = false,
  now = Date.now(),
  fetchFn,
}: {
  token: string;
  gistId: string;
  local: CatalogDocs;
  etag?: string | null;
  write?: boolean;
  now?: number;
  fetchFn?: Fetch;
}): Promise<SyncedDocs | undefined> {
  // A write merges with the gist as it is now, never a cached copy.
  const read = await fetchGist(gistId, token, write ? null : etag, fetchFn);
  if (!read) return;
  const { files } = read.gist;
  // Only a missing file reads as empty: one read as empty and written back
  // would drop what other apps keep in it.
  const text = async (name: string) => {
    const file = files[name];
    if (file === undefined) return "";
    const content = file && (await fileText(file, fetchFn));
    if (content == null || !isJson(content))
      throw new SyncError("other", `The gist's ${name} can't be read`);
    return content;
  };
  const catalogText = await text(CATALOG_FILE);
  const remote = {
    catalog: parseCatalog(catalogText),
    progress: parseProgress(await text(PROGRESS_FILE)),
  };
  const catalog = mergeCatalog(local.catalog, remote.catalog, local.seen, now);
  const progress = mergeProgress(local.progress, remote.progress, catalog, now);
  const seen = nextSeen(catalog, local.seen, remote.catalog);
  // Only entries changed here are written, into the gist's own text: what
  // the merge differs in otherwise (a purge, another app's rows) isn't sent.
  const edits = kept(editedHere(local.catalog, local.seen), catalog);
  const progressChanged = !sameProgress(progress, remote.progress);
  const dirty = progressChanged || edits.length > 0;
  const newer = newerFiles(remote.catalog, remote.progress);
  const sends =
    (edits.length > 0 && !newer.includes(CATALOG_FILE)) ||
    (progressChanged && !newer.includes(PROGRESS_FILE));
  if (!write || !sends)
    return {
      catalog,
      progress,
      seen,
      etag: read.etag,
      name: read.gist.description ?? "",
      dirty,
      newer,
    };
  const sent = await sendFiles({
    token,
    gistId,
    docs: { catalog, progress: { ...progress, updatedAt: now } },
    remote: remote.progress,
    edits,
    catalogText,
    base: read.gist.history?.[0]?.version,
    now,
    fetchFn,
  });
  // A PATCH has no precondition: what another app wrote meanwhile merges in.
  const wrote =
    sent.written === undefined ? remote.catalog : parseCatalog(sent.written);
  const after = await syncCatalogGist({
    token,
    gistId,
    local: {
      ...sent.docs,
      seen: nextSeen(
        sent.docs.catalog,
        { ...sent.versionsSeen, ...seen },
        wrote,
      ),
    },
    fetchFn,
  });
  return after as SyncedDocs;
}
