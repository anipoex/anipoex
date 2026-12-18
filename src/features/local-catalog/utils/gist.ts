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
  PROGRESS_FILE,
  type ProgressDoc,
  parseCatalog,
  parseProgress,
  serializeProgress,
} from "./files";
import {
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

/**
 * PATCHes the progress file. A PATCH has no precondition, so it can replace
 * a version another app wrote after `base` was read: any found in the
 * history is merged in and written again. Hands back the merged doc; after
 * the last round it may be unsent, which the read after it marks dirty.
 * @see https://docs.github.com/en/rest/gists/gists#get-a-gist-revision
 */
async function sendProgress({
  token,
  gistId,
  progress,
  catalog,
  base,
  fetchFn,
}: {
  token: string;
  gistId: string;
  progress: ProgressDoc;
  catalog: CatalogDoc;
  base: string | undefined;
  fetchFn?: Fetch;
}) {
  let sent = progress;
  let since = base;
  for (let round = 1; ; round++) {
    const patched = await github<Gist>(
      `/gists/${gistId}`,
      token,
      {
        method: "PATCH",
        body: JSON.stringify({
          files: { [PROGRESS_FILE]: { content: serializeProgress(sent) } },
        }),
      },
      fetchFn,
    );
    const versions = patched.history?.map((h) => h.version) ?? [];
    // shortcut: the history lists 30 versions; past that the gap isn't found.
    const end = since ? versions.indexOf(since) : -1;
    const between = end > 1 ? versions.slice(1, end).reverse() : [];
    const merged = await mergeVersions(between, sent, catalog, {
      token,
      gistId,
      fetchFn,
    });
    if (sameProgress(merged, sent)) return sent;
    const next = { ...merged, updatedAt: progress.updatedAt };
    if (round === MAX_ROUNDS) return next;
    sent = next;
    since = versions[0];
  }
}

/**
 * `progress` with the gist's `versions` merged in, oldest first. Each keeps
 * the manga its own catalog added; a version that fails to load ends it.
 */
async function mergeVersions(
  versions: string[],
  progress: ProgressDoc,
  catalog: CatalogDoc,
  {
    token,
    gistId,
    fetchFn,
  }: { token: string; gistId: string; fetchFn?: Fetch },
) {
  let merged = progress;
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
      const theirs = parseCatalog(await read(CATALOG_FILE));
      const known = { ...catalog, manga: [...catalog.manga, ...theirs.manga] };
      const text = await read(PROGRESS_FILE);
      if (text) merged = mergeProgress(merged, parseProgress(text), known);
    } catch {
      break;
    }
  }
  return merged;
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
  const remote = {
    catalog: parseCatalog(await text(CATALOG_FILE)),
    progress: parseProgress(await text(PROGRESS_FILE)),
  };
  const catalog = mergeCatalog(local.catalog, remote.catalog, local.seen, now);
  const progress = mergeProgress(local.progress, remote.progress, catalog);
  // Only progress is written: the catalog file is the other app's to edit.
  const dirty = !sameProgress(progress, remote.progress);
  if (!write || !dirty)
    return {
      catalog,
      progress,
      seen: seenOf(remote.catalog),
      etag: read.etag,
      name: read.gist.description ?? "",
      dirty,
    };
  const sent = {
    catalog,
    progress: await sendProgress({
      token,
      gistId,
      progress: { ...progress, updatedAt: now },
      catalog,
      base: read.gist.history?.[0]?.version,
      fetchFn,
    }),
  };
  // A PATCH has no precondition: what another app wrote meanwhile merges in.
  const after = await syncCatalogGist({
    token,
    gistId,
    local: { ...sent, seen: seenOf(sent.catalog) },
    fetchFn,
  });
  return after as SyncedDocs;
}
