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

/** A gist on a fake GitHub: GET answers 304 to its ETag, PATCH writes files. */
function fakeGist(files: Record<string, string>) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  let version = 1;
  const fn = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body });
    if (url.startsWith("https://raw.example")) return new Response("raw");
    if (method === "PATCH") {
      for (const [name, file] of Object.entries(
        body.files as Record<string, { content: string }>,
      ))
        files[name] = file.content;
      version++;
      return Response.json({});
    }
    const etag = `"v${version}"`;
    const headers = init.headers as Record<string, string>;
    if (headers["If-None-Match"] === etag)
      return new Response(null, { status: 304 });
    const gistFiles = Object.fromEntries(
      Object.entries(files).map(([name, content]) => [name, { content }]),
    );
    return Response.json({ id: "g", files: gistFiles }, { headers: { etag } });
  }) as typeof fetch;
  return { fn, calls, files };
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

  it("never writes the catalog file, even with an entry only it has", async () => {
    const gist = fakeGist({
      [CATALOG_FILE]: serializeCatalog(catalog(1)),
      [PROGRESS_FILE]: serializeProgress(progress()),
    });
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1 },
    };
    await sync(gist.fn, { local, write: true });
    const patches = gist.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(1);
    const sent = patches[0]?.body as { files: object } | undefined;
    expect(Object.keys(sent?.files ?? {})).toEqual([PROGRESS_FILE]);
    expect(gist.files[CATALOG_FILE]).toBe(serializeCatalog(catalog(1)));
    expect(JSON.parse(gist.files[PROGRESS_FILE] ?? "").updatedAt).toBe(9);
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

  it("never writes over a file it can't read", async () => {
    const gist = fakeGist({ [CATALOG_FILE]: "{ broken" });
    const local = { ...empty, catalog: catalog(1) };
    const error = await sync(gist.fn, { local, write: true }).catch((e) => e);
    expect(error).toBeInstanceOf(SyncError);
    expect(gist.calls.map((c) => c.method)).toEqual(["GET"]);
  });

  it("lets another app's removal right after the write stand", async () => {
    const gist = fakeGist({ [CATALOG_FILE]: serializeCatalog(catalog(1)) });
    const patch = gist.fn;
    const fn = (async (url: string, init: RequestInit = {}) => {
      const res = await patch(url, init);
      // Between the write and the read again, another app removes 2.
      if (init.method === "PATCH")
        gist.files[CATALOG_FILE] = serializeCatalog(catalog(1, 3));
      return res;
    }) as typeof fetch;
    const local = {
      catalog: catalog(1, 2),
      progress: progress({ "1": { progress: 2, updatedAt: 5 } }),
      seen: { 1: 1, 2: 1 },
    };
    gist.files[CATALOG_FILE] = serializeCatalog(catalog(1, 2));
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
