import type { SyncTarget } from "./sync-tables";

const API = "https://api.github.com";

/** The file that marks a gist as this app's, so any device can find it. */
export const MANIFEST = "anipoex-manifest.json";

/** Why a sync failed, so the Sync section can say what to do. */
export class SyncError extends Error {
  constructor(
    readonly kind: "offline" | "auth" | "other",
    message: string,
    /** When GitHub said to try again, in epoch ms; nothing is sent before. */
    readonly retryAt?: number,
  ) {
    super(message);
  }
}

/** How long to wait when GitHub limits a token but doesn't say. */
const LIMIT_WAIT_MS = 5 * 60 * 1000;

type Fetch = typeof fetch;

export interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

export interface Gist {
  id: string;
  description?: string | null;
  files: Record<string, GistFile | null>;
  /** Its revisions, newest first. */
  history?: { version: string }[];
}

async function send(url: string, init: RequestInit, fetchFn: Fetch) {
  let res: Response;
  try {
    // A browser keeps GitHub's 60 s cache: a just-pushed file would read old.
    res = await fetchFn(url, { ...init, cache: "no-store" });
  } catch {
    throw new SyncError("offline", "No connection to GitHub");
  }
  if (res.status === 401) {
    throw new SyncError("auth", "GitHub access was revoked");
  }
  if (!res.ok) {
    const retryAt = await limitedUntil(res);
    throw Object.assign(
      new SyncError(
        "other",
        retryAt
          ? "GitHub asked to wait; it tries again later"
          : `GitHub answered ${res.status}`,
        retryAt,
      ),
      { status: res.status },
    );
  }
  return res;
}

/**
 * Until when GitHub limits the token: `retry-after`, the reset time once
 * nothing remains, or a few minutes (the write limit sends neither header).
 * @see https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#exceeding-the-rate-limit
 */
async function limitedUntil(res: Response) {
  if (res.status !== 403 && res.status !== 429) return undefined;
  const retryAfter = Number(res.headers.get("retry-after"));
  if (retryAfter > 0) return Date.now() + retryAfter * 1000;
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (res.headers.get("x-ratelimit-remaining") === "0" && reset > 0) {
    return reset * 1000;
  }
  const said = /rate limit/i.test(await res.text().catch(() => ""));
  return res.status === 429 || said ? Date.now() + LIMIT_WAIT_MS : undefined;
}

/** A GitHub API call: offline and a refused token become a `SyncError`. */
function request(
  path: string,
  token: string,
  init: RequestInit = {},
  fetchFn: Fetch = fetch,
) {
  return send(
    `${API}${path}`,
    {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    },
    fetchFn,
  );
}

/** A GitHub API call's JSON; see `request`. */
export async function github<T>(
  path: string,
  token: string,
  init?: RequestInit,
  fetchFn?: Fetch,
): Promise<T> {
  return (await request(path, token, init, fetchFn)).json() as Promise<T>;
}

/** The signed-in GitHub user, to show in the Sync section. */
export const fetchGitHubUser = (token: string, fetchFn?: Fetch) =>
  github<{ login: string; avatar_url: string }>("/user", token, {}, fetchFn);

/** This app's gist among the user's, or a new private one. */
export async function findOrCreateGist(token: string, fetchFn?: Fetch) {
  for (let page = 1; ; page++) {
    const gists = await github<Gist[]>(
      `/gists?per_page=100&page=${page}`,
      token,
      {},
      fetchFn,
    );
    const found = gists.find((gist) => MANIFEST in gist.files);
    if (found) return found.id;
    if (gists.length < 100) break;
  }
  const created = await github<Gist>(
    "/gists",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        description: "Anipoex sync",
        public: false,
        files: {
          [MANIFEST]: {
            content: `${JSON.stringify({ app: "anipoex", format: 1 }, null, 2)}\n`,
          },
        },
      }),
    },
    fetchFn,
  );
  return created.id;
}

/**
 * A gist and its ETag; undefined when it hasn't changed since `etag` (a 304,
 * which doesn't count against GitHub's rate limit).
 */
export async function fetchGist(
  id: string,
  token: string,
  etag?: string | null,
  fetchFn?: Fetch,
) {
  try {
    const res = await request(
      `/gists/${id}`,
      token,
      etag ? { headers: { "If-None-Match": etag } } : {},
      fetchFn,
    );
    return {
      etag: res.headers.get("etag"),
      gist: (await res.json()) as Gist,
    };
  } catch (error) {
    if (etag && (error as { status?: number }).status === 304) return;
    throw error;
  }
}

/** A gist file's whole text. */
export async function fileText(file: GistFile, fetchFn: Fetch = fetch) {
  // The API cuts a file's content at 1 MB; the raw URL has it whole.
  if (!file.truncated && file.content != null) return file.content;
  // A secret gist's raw URL needs no token; without headers a browser
  // sends it as is, with no preflight to another host.
  if (!file.raw_url) return undefined;
  return (await send(file.raw_url, {}, fetchFn)).text();
}

/**
 * The gist as a sync target. `gistId` is read and kept by the caller, so a
 * device finds its gist once; a deleted gist is looked up (or made) again.
 */
export function createGistTarget({
  token,
  gistId,
  fetchFn,
}: {
  token: string;
  gistId: { get(): string | undefined; set(id: string | undefined): void };
  fetchFn?: Fetch;
}): SyncTarget {
  let files: Record<string, GistFile | null> = {};
  // Downloading every device's files each sync costs megabytes: the gist
  // answers 304 to its ETag, and a file's raw URL changes with its content.
  let cached: { id: string; etag: string | null; gist: Gist } | undefined;
  const raws = new Map<string, string>();

  const getGist = async (id: string) => {
    const fresh = await fetchGist(
      id,
      token,
      cached?.id === id ? cached.etag : null,
      fetchFn,
    );
    if (fresh) cached = { id, ...fresh };
    // A 304 comes only to a cached gist's ETag.
    return (cached as NonNullable<typeof cached>).gist;
  };

  const load = async () => {
    let id = gistId.get() ?? (await findOrCreateGist(token, fetchFn));
    gistId.set(id);
    try {
      return { id, gist: await getGist(id) };
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error;
      gistId.set(undefined);
      id = await findOrCreateGist(token, fetchFn);
      gistId.set(id);
      return { id, gist: await getGist(id) };
    }
  };

  return {
    async list() {
      ({ files } = (await load()).gist);
      const current = new Set(Object.values(files).map((f) => f?.raw_url));
      for (const url of raws.keys()) if (!current.has(url)) raws.delete(url);
      return Object.keys(files);
    },
    async read(name) {
      const file = files[name];
      if (!file) return undefined;
      const whole = !file.truncated && file.content != null;
      if (whole || !file.raw_url) return fileText(file, fetchFn);
      const known = raws.get(file.raw_url);
      if (known !== undefined) return known;
      const text = await fileText(file, fetchFn);
      if (text !== undefined) raws.set(file.raw_url, text);
      return text;
    },
    async write(next) {
      const id = gistId.get() ?? (await load()).id;
      await github(
        `/gists/${id}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({
            files: Object.fromEntries(
              Object.entries(next).map(([name, content]) => [
                name,
                { content },
              ]),
            ),
          }),
        },
        fetchFn,
      );
    },
    async remove(names) {
      const id = gistId.get();
      if (!id || !names.length) return;
      // A file set to null is deleted from the gist.
      await github(
        `/gists/${id}`,
        token,
        {
          method: "PATCH",
          body: JSON.stringify({
            files: Object.fromEntries(names.map((name) => [name, null])),
          }),
        },
        fetchFn,
      );
    },
  };
}
