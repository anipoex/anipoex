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
  serializeCatalog,
  serializeProgress,
} from "./files";
import {
  mergeCatalog,
  mergeProgress,
  type Seen,
  sameCatalog,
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
 * Reads the gist and merges `local` into it; with `write`, sends both files
 * when they changed and reads again. Undefined when unchanged since `etag`.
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
  const catalog = mergeCatalog(local.catalog, remote.catalog, local.seen);
  const progress = mergeProgress(local.progress, remote.progress, catalog);
  const dirty =
    !sameCatalog(catalog, remote.catalog) ||
    !sameProgress(progress, remote.progress);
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
    catalog: { ...catalog, updatedAt: now },
    progress: { ...progress, updatedAt: now },
  };
  await github(
    `/gists/${gistId}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({
        files: {
          [CATALOG_FILE]: { content: serializeCatalog(sent.catalog) },
          [PROGRESS_FILE]: { content: serializeProgress(sent.progress) },
        },
      }),
    },
    fetchFn,
  );
  // A PATCH has no precondition: what another app wrote meanwhile merges in.
  const after = await syncCatalogGist({
    token,
    gistId,
    local: { ...sent, seen: seenOf(sent.catalog) },
    fetchFn,
  });
  return after as SyncedDocs;
}
