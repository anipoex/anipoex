import {
  fetchGist,
  fileText,
  type Gist,
  github,
  SyncError,
} from "@/features/sync/utils/github";
import {
  type CatalogDoc,
  type ProgressDoc,
  parseCatalog,
  parseProgress,
  pickFiles,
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
  /** The device has changes the gist doesn't. */
  dirty: boolean;
}

/** The user's gists that hold a catalog file. */
export async function findCatalogGists(token: string, fetchFn?: Fetch) {
  const found: string[] = [];
  for (let page = 1; ; page++) {
    const gists = await github<Gist[]>(
      `/gists?per_page=100&page=${page}`,
      token,
      {},
      fetchFn,
    );
    for (const gist of gists) {
      const names = Object.keys(gist.files);
      if (names.includes(pickFiles(names).catalog)) found.push(gist.id);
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
  const names = pickFiles(Object.keys(files));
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
    catalog: parseCatalog(await text(names.catalog)),
    progress: parseProgress(await text(names.progress)),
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
      dirty,
    };
  const sent = {
    catalog: { ...catalog, updatedAt: now },
    progress: { ...progress, updatedAt: now },
  };
  // Under the names read: a new name would add a second file.
  await github(
    `/gists/${gistId}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({
        files: {
          [names.catalog]: { content: serializeCatalog(sent.catalog) },
          [names.progress]: { content: serializeProgress(sent.progress) },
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
