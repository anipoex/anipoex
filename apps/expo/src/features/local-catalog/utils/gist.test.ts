import { describe, expect, it } from "bun:test";
import { SyncError } from "@/features/sync/utils/github";
import {
  CATALOG_FILE,
  type CatalogDoc,
  PROGRESS_FILE,
  type ProgressDoc,
  serializeCatalog,
  serializeProgress,
} from "./files";
import { type CatalogDocs, findCatalogGists, syncCatalogGist } from "./gist";

const API = "https://api.github.com/gists";

const catalog = (...ids: number[]): CatalogDoc => ({
  updatedAt: 1,
  manga: ids.map((id) => ({
    id,
    title: { userPreferred: `Example ${id}` },
    updatedAt: 1,
  })),
  anime: [],
});
const progress = (manga: ProgressDoc["manga"] = {}): ProgressDoc => ({
  version: 1,
  updatedAt: 1,
  manga,
  anime: {},
});
const empty: CatalogDocs = {
  catalog: catalog(),
  progress: progress(),
  seen: {},
};

/**
 * A gist on a fake GitHub: GET answers 304 to its ETag, PATCH writes files,
 * and each write is a revision in its history, newest first.
 */
function fakeGist(files: Record<string, string>) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const revisions = [{ version: "v1", files: { ...files } }];
  /** A write by anyone, this device or another app. */
  const commit = (changed: Record<string, string>) => {
    Object.assign(files, changed);
    revisions.unshift({
      version: `v${revisions.length + 1}`,
      files: { ...files },
    });
  };
  const gist = (version = revisions[0]) =>
    Response.json(
      {
        id: "g",
        files: Object.fromEntries(
          Object.entries(version?.files ?? {}).map(([name, content]) => [
            name,
            { content },
          ]),
        ),
        history: revisions.map((r) => ({ version: r.version })),
      },
      { headers: { etag: `"${revisions[0]?.version}"` } },
    );
  const fn = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url.startsWith("https://raw.example")) return new Response("raw");
    if (method === "PATCH") {
      commit(
        Object.fromEntries(
          Object.entries(body.files as Record<string, { content: string }>).map(
            ([name, file]) => [name, file.content],
          ),
        ),
      );
      return gist();
    }
    const sha = url.slice(`${API}/g/`.length);
    if (url.startsWith(`${API}/g/`))
      return gist(revisions.find((r) => r.version === sha));
    const headers = init.headers as Record<string, string>;
    if (headers["If-None-Match"] === `"${revisions[0]?.version}"`)
      return new Response(null, { status: 304 });
    return gist();
  }) as typeof fetch;
  return { fn, calls, files, commit };
}

const sync = (
  fetchFn: typeof fetch,
  options: Partial<Parameters<typeof syncCatalogGist>[0]> = {},
) =>
  syncCatalogGist({
    token: "t",
    gistId: "g",
    local: empty,
    now: 9,
    fetchFn,
    ...options,
  });

describe("syncCatalogGist", () => {
  it("reads both files once and reuses the device's copy on a 304", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(
        progress({ "1": { progress: 3, updatedAt: 1 } }),
      ),
    });
    const first = await sync(gist.fn);
    expect(first?.catalog.manga.map((e) => e.id)).toEqual([1]);
    expect(first?.progress.manga["1"]?.progress).toBe(3);
    expect(first?.seen).toEqual({ 1: 1 });
    expect(first?.dirty).toBe(false);
    expect(await sync(gist.fn, { etag: first?.etag })).toBeUndefined();
    expect(gist.calls.map((c) => c.method)).toEqual(["GET", "GET"]);
  });

  it("reads a truncated file from its raw URL", async () => {
    const fn = (async (url: string) =>
      url.startsWith(API)
        ? Response.json({
            id: "g",
            files: {
              [CATALOG_FILE]: {
                truncated: true,
                raw_url: "https://raw.example/catalog",
              },
            },
          })
        : new Response(serializeCatalog(catalog(4)))) as typeof fetch;
    expect((await sync(fn))?.catalog.manga[0]?.id).toBe(4);
  });

  it("sends an entry added here with the progress, in one write", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "2": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const synced = await sync(gist.fn, { local, write: true });
    const patches = gist.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(1);
    const sent = patches[0]?.body as { files: object } | undefined;
    expect(Object.keys(sent?.files ?? {}).sort()).toEqual(
      [CATALOG_FILE, PROGRESS_FILE].sort(),
    );
    expect(gist.files[CATALOG_FILE]).toBe(
      serializeCatalog({ ...catalog(1, 2), updatedAt: 9 }),
    );
    expect(JSON.parse(gist.files[PROGRESS_FILE] ?? "").updatedAt).toBe(9);
    expect(synced?.dirty).toBe(false);
  });

  it("sends a removal here as a tombstone, and only the catalog", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1, 2)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const gone = { id: 2, updatedAt: 5, deletedAt: 5 };
    const local = {
      catalog: { ...catalog(1), manga: [...catalog(1).manga, gone] },
      progress: progress(),
      seen: { 1: 1, 2: 1 },
    };
    await sync(gist.fn, { local, write: true, now: 9 });
    const sent = gist.calls.find((c) => c.method === "PATCH")?.body as {
      files: object;
    };
    expect(Object.keys(sent.files)).toEqual([CATALOG_FILE]);
    expect(JSON.parse(gist.files[CATALOG_FILE] ?? "").manga[1]).toEqual(gone);
  });

  it("keeps an entry another app wrote between its read and its own", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const fn = (async (url: string, init: RequestInit = {}) => {
      if (
        init.method === "PATCH" &&
        gist.calls.every((c) => c.method !== "PATCH")
      )
        gist.commit({ [CATALOG_FILE]: serializeCatalog(catalog(1, 9)) });
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress(),
      seen: { 1: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(gist.files[CATALOG_FILE]).toBe(
      serializeCatalog({ ...catalog(1, 2, 9), updatedAt: 9 }),
    );
    expect(synced?.catalog.manga.map((e) => e.id)).toEqual([1, 2, 9]);
  });

  it("drops an entry another app added and dropped while it wrote", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const fn = (async (url: string, init: RequestInit = {}) => {
      if (
        init.method === "PATCH" &&
        gist.calls.every((c) => c.method !== "PATCH")
      ) {
        gist.commit({ [CATALOG_FILE]: serializeCatalog(catalog(1, 9)) });
        gist.commit({ [CATALOG_FILE]: serializeCatalog(catalog(1, 8)) });
      }
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress(),
      seen: { 1: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(synced?.catalog.manga.map((e) => e.id)).toEqual([1, 2, 8]);
  });

  it("keeps another app's entry when a later round finds only progress changed", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    let patches = 0;
    const fn = (async (url: string, init: RequestInit = {}) => {
      if (init.method === "PATCH") {
        patches++;
        if (patches === 1)
          gist.commit({ [CATALOG_FILE]: serializeCatalog(catalog(1, 9)) });
        if (patches === 2)
          gist.commit({
            [PROGRESS_FILE]: serializeProgress(
              progress({ "9": { progress: 1, updatedAt: 7 } }),
            ),
          });
      }
      return gist.fn(url, init);
    }) as typeof fetch;
    // Read back, our entry gains a `userPreferred`; ours still wins the tie
    // by content, so the merge keeps our object and the round sends it.
    const ours = {
      ...catalog(1),
      manga: [
        ...catalog(1).manga,
        { id: 2, title: { english: "Example 2" }, updatedAt: 1 },
      ],
    };
    const local = { catalog: ours, progress: progress(), seen: { 1: 1 } };
    await sync(fn, { local, write: true });
    const ids = JSON.parse(gist.files[CATALOG_FILE] ?? "").manga.map(
      (e: { id: number }) => e.id,
    );
    expect(ids).toEqual([1, 2, 9]);
  });

  it("writes into a catalog emptied elsewhere only what it added since", async () => {
    // Writing the whole copy would bring every removed entry back.
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog()),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const first = await sync(gist.fn, { local, write: true });
    const ids = () =>
      JSON.parse(gist.files[CATALOG_FILE] ?? "").manga.map(
        (e: { id: number }) => e.id,
      );
    expect(ids()).toEqual([2]);
    if (!first) throw new Error("no sync");
    const edited = {
      ...first,
      progress: progress({ "2": { progress: 5, updatedAt: 20 } }),
    };
    await sync(gist.fn, { local: edited, write: true });
    expect(ids()).toEqual([2]);
  });

  it("never writes a file a newer app's format wrote, and says so", async () => {
    const newer = JSON.stringify({
      ...JSON.parse(serializeCatalog(catalog(1))),
      version: 3,
    });
    const gist = fakeGist({
      [CATALOG_FILE]: newer,
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const synced = await sync(gist.fn, { local, write: true });
    const sent = gist.calls.find((c) => c.method === "PATCH")?.body as {
      files: object;
    };
    expect(Object.keys(sent.files)).toEqual([PROGRESS_FILE]);
    expect(gist.files[CATALOG_FILE]).toBe(newer);
    expect(synced?.catalog.manga.map((e) => e.id)).toEqual([1, 2]);
    expect(synced?.newer).toEqual([CATALOG_FILE]);
    expect(synced?.dirty).toBe(true);
  });

  it("writes a file at the version it knows", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress({ ...progress(), version: 1 }),
    });
    const local = {
      catalog: catalog(1),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const synced = await sync(gist.fn, { local, write: true });
    expect(gist.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    expect(synced?.newer).toEqual([]);
    const higher = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress({ ...progress(), version: 2 }),
    });
    const blocked = await sync(higher.fn, { local, write: true });
    expect(higher.calls.some((c) => c.method === "PATCH")).toBe(false);
    expect(blocked?.newer).toEqual([PROGRESS_FILE]);
  });

  it("sends progress alone, leaving rows it can't read and old tombstones as they are", async () => {
    const day = 24 * 60 * 60 * 1000;
    const text = JSON.stringify({
      version: 2,
      updatedAt: 1,
      manga: [
        { id: 1, title: "A", updatedAt: 1 },
        { id: 2, updatedAt: 1, deletedAt: 1 },
        { id: 3, title: {} },
      ],
      anime: [],
    });
    const gist = fakeGist({
      [CATALOG_FILE]: text,
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const read = await sync(gist.fn, { now: 200 * day });
    if (!read) throw new Error("no read");
    const local = {
      ...read,
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
    };
    await sync(gist.fn, { local, write: true, now: 200 * day });
    const sent = gist.calls.find((c) => c.method === "PATCH")?.body as {
      files: object;
    };
    expect(Object.keys(sent.files)).toEqual([PROGRESS_FILE]);
    expect(gist.files[CATALOG_FILE]).toBe(text);
  });

  it("sends only the progress file when only progress changed", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1),
      progress: progress({ "1": { progress: 4, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const synced = await sync(gist.fn, { local, write: true });
    const patches = gist.calls.filter((c) => c.method === "PATCH");
    const sent = patches[0]?.body as { files: object } | undefined;
    expect(Object.keys(sent?.files ?? {})).toEqual([PROGRESS_FILE]);
    expect(JSON.parse(gist.files[CATALOG_FILE] ?? "").updatedAt).toBe(1);
    expect(synced?.progress.manga["1"]?.progress).toBe(4);
    expect(synced?.dirty).toBe(false);
  });

  it("merges a write that landed between its read and its own", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1, 2)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const fn = (async (url: string, init: RequestInit = {}) => {
      // Another app saves manga 2 just before this device's first write.
      if (
        init.method === "PATCH" &&
        gist.calls.every((c) => c.method !== "PATCH")
      )
        gist.commit({
          [PROGRESS_FILE]: serializeProgress(
            progress({ "2": { progress: 7, updatedAt: 6 } }),
          ),
        });
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 3, updatedAt: 5 } }),
      seen: { 1: 1, 2: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(gist.calls.filter((c) => c.method === "PATCH")).toHaveLength(2);
    const written = JSON.parse(gist.files[PROGRESS_FILE] ?? "").manga;
    expect(written["1"].progress).toBe(3);
    expect(written["2"].progress).toBe(7);
    expect(synced?.progress.manga["2"]?.progress).toBe(7);
  });

  it("keeps the progress of a manga another app added in between", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const fn = (async (url: string, init: RequestInit = {}) => {
      if (
        init.method === "PATCH" &&
        gist.calls.every((c) => c.method !== "PATCH")
      )
        gist.commit({
          [CATALOG_FILE]: serializeCatalog(catalog(1, 9)),
          [PROGRESS_FILE]: serializeProgress(
            progress({ "9": { progress: 4, updatedAt: 6 } }),
          ),
        });
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1),
      progress: progress({ "1": { progress: 3, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    const written = JSON.parse(gist.files[PROGRESS_FILE] ?? "").manga;
    expect(written["9"].progress).toBe(4);
    expect(written["1"].progress).toBe(3);
    expect(synced?.progress.manga["9"]?.progress).toBe(4);
  });

  it("leaves a merge it ran out of rounds for to the next sync", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1, 2)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    let other = 0;
    const fn = (async (url: string, init: RequestInit = {}) => {
      // Another app writes before every one of this device's writes.
      if (init.method === "PATCH") {
        other++;
        gist.commit({
          [PROGRESS_FILE]: serializeProgress(
            progress({ "2": { progress: other, updatedAt: 10 + other } }),
          ),
        });
      }
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 3, updatedAt: 5 } }),
      seen: { 1: 1, 2: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(gist.calls.filter((c) => c.method === "PATCH")).toHaveLength(3);
    expect(synced?.progress.manga["2"]?.progress).toBe(3);
    expect(synced?.progress.manga["1"]?.progress).toBe(3);
    expect(synced?.dirty).toBe(true);
  });

  it("finishes the write when a version in between can't be read", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1, 2)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const fn = (async (url: string, init: RequestInit = {}) => {
      if (
        init.method === "PATCH" &&
        gist.calls.every((c) => c.method !== "PATCH")
      )
        gist.commit({
          [PROGRESS_FILE]: serializeProgress(
            progress({ "2": { progress: 7, updatedAt: 6 } }),
          ),
        });
      if (url.startsWith(`${API}/g/`))
        throw new TypeError("Network request failed");
      return gist.fn(url, init);
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 3, updatedAt: 5 } }),
      seen: { 1: 1, 2: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(gist.calls.filter((c) => c.method === "PATCH")).toHaveLength(1);
    expect(synced?.progress.manga["1"]?.progress).toBe(3);
  });

  it("writes once when nothing landed in between", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1),
      progress: progress({ "1": { progress: 3, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    await sync(gist.fn, { local, write: true });
    expect(gist.calls.map((c) => c.method)).toEqual(["GET", "PATCH", "GET"]);
  });

  it("never writes over a file it can't read", async () => {
    const gist = fakeGist({ [CATALOG_FILE]: "{ broken" });
    const local = { ...empty, catalog: catalog(1) };
    const error = await sync(gist.fn, { local, write: true }).catch((e) => e);
    expect(error).toBeInstanceOf(SyncError);
    expect(gist.calls.map((c) => c.method)).toEqual(["GET"]);
  });

  it("lets another app's removal right after the write stand", async () => {
    const gist = fakeGist({ [CATALOG_FILE]: serializeCatalog(catalog(1, 2)) });
    const patch = gist.fn;
    const fn = (async (url: string, init: RequestInit = {}) => {
      const res = await patch(url, init);
      // Between the write and the read again, another app removes 2.
      if (init.method === "PATCH")
        gist.commit({ [CATALOG_FILE]: serializeCatalog(catalog(1, 3)) });
      return res;
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1, 2: 1 },
    };
    const synced = await sync(fn, { local, write: true });
    expect(synced?.catalog.manga.map((e) => e.id)).toEqual([1, 3]);
    expect(synced?.progress.manga["1"]?.progress).toBe(2);
    expect(synced?.dirty).toBe(false);
  });

  it("sends nothing when the gist already has it", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = { catalog: catalog(1), progress: progress(), seen: { 1: 1 } };
    const synced = await sync(gist.fn, { local, write: true });
    expect(gist.calls.map((c) => c.method)).toEqual(["GET"]);
    expect(synced?.dirty).toBe(false);
  });

  it("marks a read that leaves changes to send as dirty", async () => {
    const gist = fakeGist({ [CATALOG_FILE]: serializeCatalog(catalog(1)) });
    const local = {
      ...empty,
      catalog: catalog(1),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
    };
    expect((await sync(gist.fn, { local }))?.dirty).toBe(true);
    expect(gist.calls.map((c) => c.method)).toEqual(["GET"]);
  });

  it("says when GitHub asks to wait", async () => {
    const fn = (async () =>
      new Response("API rate limit exceeded", {
        status: 403,
        headers: { "retry-after": "60" },
      })) as unknown as typeof fetch;
    const error = (await sync(fn).catch((e) => e)) as SyncError;
    expect(error.retryAt).toBeGreaterThan(Date.now() + 50_000);
  });
});

describe("findCatalogGists", () => {
  it("finds every gist with a catalog file", async () => {
    const fn = (async () =>
      Response.json([
        {
          id: "a",
          description: "Catalog",
          updated_at: "2026-12-01T00:00:00Z",
          files: { [CATALOG_FILE]: {} },
        },
        { id: "b", files: { "notes.md": {} } },
        { id: "d", files: { [PROGRESS_FILE]: {} } },
      ])) as unknown as typeof fetch;
    expect(await findCatalogGists("t", fn)).toEqual([
      {
        id: "a",
        description: "Catalog",
        updatedAt: Date.parse("2026-12-01T00:00:00Z"),
      },
    ]);
  });
});
