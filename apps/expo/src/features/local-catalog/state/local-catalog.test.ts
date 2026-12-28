import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import {
  CATALOG_FILE,
  type CatalogDoc,
  PROGRESS_FILE,
  serializeCatalog,
} from "../utils/files";

const tables: Record<string, unknown> = {};
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = (name: string) => tables[name];
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));

const catalog = (...ids: number[]): CatalogDoc => ({
  updatedAt: 1,
  manga: ids.map((id) => ({
    id,
    title: { userPreferred: `Example ${id}` },
    updatedAt: 1,
  })),
  anime: [],
});
const progress = { version: 1, updatedAt: 1, manga: {}, anime: {} };
/** Catalog id 1 read to chapter `chapter`: an edit made on this device. */
const read = (chapter: number) => ({
  catalog: catalog(1),
  progress: {
    ...progress,
    manga: { "1": { progress: chapter, updatedAt: 1000 + chapter } },
  },
});

// What the device stored before this launch.
tables["local-catalog"] = {
  docs: { catalog: catalog(1), progress, seen: { 1: 1 } },
  etag: '"v1"',
  dirty: false,
};

const {
  catalogReading$,
  localCatalog$,
  pull,
  push,
  resetLocalCatalog,
  setLocalDocs,
  syncCatalog,
} = await import("./local-catalog");

/** The gist's catalog file, what each request did, and a gate to hold them. */
let gistFile = serializeCatalog(catalog(1));
let progressFile: string | undefined;
/** The chapter the gist's progress file has for catalog id 1. */
const sentChapter = () =>
  progressFile && JSON.parse(progressFile).manga["1"]?.progress;
let calls: string[] = [];
let sentEtags: (string | undefined)[] = [];
let offline = false;
let gate: Promise<void> | undefined;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (_url: string, init: RequestInit = {}) => {
  const method = init.method ?? "GET";
  calls.push(method);
  sentEtags.push(
    (init.headers as Record<string, string> | undefined)?.["If-None-Match"],
  );
  await gate;
  if (offline) throw new TypeError("Network request failed");
  if (method === "PATCH") {
    const body = JSON.parse(String(init.body));
    gistFile = body.files[CATALOG_FILE]?.content ?? gistFile;
    progressFile = body.files[PROGRESS_FILE]?.content ?? progressFile;
    return Response.json({});
  }
  return Response.json(
    {
      id: "g",
      description: "Example catalog",
      files: {
        [CATALOG_FILE]: { content: gistFile },
        ...(progressFile && { [PROGRESS_FILE]: { content: progressFile } }),
      },
    },
    { headers: { etag: `"${gistFile.length}-${progressFile?.length}"` } },
  );
}) as typeof fetch;
afterAll(() => {
  globalThis.fetch = realFetch;
});

const access = { token: "t", gistId: "g" };
const ids = () => localCatalog$.docs.get()?.catalog.manga.map((e) => e.id);

describe("localCatalog$", () => {
  it("restores the device's copy from storage", () => {
    expect(ids()).toEqual([1]);
    expect(localCatalog$.etag.get()).toBe('"v1"');
    // Opaque: Legend keeps no node per entry field.
    const marks = Object.getOwnPropertySymbols(localCatalog$.docs.peek());
    expect(marks.map((mark) => mark.description)).toContain("opaque");
  });

  it("reads a stored copy with no name whole once, then by ETag", async () => {
    sentEtags = [];
    await pull(access);
    expect(localCatalog$.name.get()).toBe("Example catalog");
    await pull(access);
    expect(sentEtags[0]).toBeUndefined();
    expect(sentEtags[1]).toBe(localCatalog$.etag.get());
  });

  describe("syncing", () => {
    beforeEach(() => {
      resetLocalCatalog();
      gistFile = serializeCatalog(catalog(1));
      progressFile = undefined;
      calls = [];
      offline = false;
      gate = undefined;
    });

    it("pulls the gist, then asks again with its ETag", async () => {
      await pull(access);
      expect(ids()).toEqual([1]);
      expect(localCatalog$.dirty.get()).toBe(false);
      gistFile = serializeCatalog(catalog(1, 2));
      await pull(access);
      expect(ids()).toEqual([1, 2]);
    });

    it("keeps an offline change dirty and sends it on the next push", async () => {
      await pull(access);
      setLocalDocs(read(3));
      offline = true;
      await expect(push(access)).rejects.toThrow();
      expect(localCatalog$.dirty.get()).toBe(true);
      offline = false;
      await push(access);
      expect(calls).toContain("PATCH");
      expect(localCatalog$.dirty.get()).toBe(false);
      expect(sentChapter()).toBe(3);
    });

    it("runs two pulls at once only once", async () => {
      await Promise.all([pull(access), pull(access)]);
      expect(calls).toEqual(["GET"]);
    });

    it("pushes nothing when the device has no changes", async () => {
      await push(access);
      expect(calls).toEqual([]);
    });

    it("drops what a run brings after a reset", async () => {
      let open = () => {};
      gate = new Promise((resolve) => (open = resolve));
      const running = pull(access);
      await Bun.sleep(0);
      resetLocalCatalog();
      open();
      await running;
      expect(localCatalog$.docs.get()).toBeUndefined();
    });

    it("drops a pull that waited behind a push through a reset", async () => {
      await pull(access);
      setLocalDocs(read(2));
      let open = () => {};
      gate = new Promise((resolve) => (open = resolve));
      const pushing = push(access);
      const waiting = pull(access);
      await Bun.sleep(0);
      resetLocalCatalog();
      open();
      await Promise.all([pushing, waiting]);
      expect(localCatalog$.docs.get()).toBeUndefined();
      expect(localCatalog$.etag.get()).toBeUndefined();
    });

    it("sends a change made while a push runs", async () => {
      await pull(access);
      setLocalDocs(read(2));
      let open = () => {};
      gate = new Promise((resolve) => (open = resolve));
      const first = push(access);
      await Bun.sleep(0);
      setLocalDocs(read(3));
      const second = push(access);
      expect(push(access)).toBe(second);
      open();
      await Promise.all([first, second]);
      expect(localCatalog$.dirty.get()).toBe(false);
      expect(sentChapter()).toBe(3);
    });

    it("keeps a change made while a pull runs", async () => {
      let open = () => {};
      gate = new Promise((resolve) => (open = resolve));
      const running = pull(access);
      await Bun.sleep(0);
      setLocalDocs({ catalog: catalog(4), progress });
      open();
      await running;
      expect(ids()).toEqual([4]);
      expect(localCatalog$.dirty.get()).toBe(true);
    });

    it("reads the gist, writes nothing unchanged, and keeps when it landed", async () => {
      gistFile = serializeCatalog(catalog(1, 5));
      const read = syncCatalog(access);
      expect(catalogReading$.get()).toBe(true);
      await read;
      expect(catalogReading$.get()).toBe(false);
      expect(ids()).toEqual([1, 5]);
      expect(localCatalog$.name.get()).toBe("Example catalog");
      expect(calls).toEqual(["GET"]);
      expect(localCatalog$.lastSync.get()).toBeGreaterThan(0);
      expect(localCatalog$.error.get()).toBeUndefined();
    });

    it("sends a change made here, reading the gist once", async () => {
      await pull(access);
      setLocalDocs(read(6));
      calls = [];
      await syncCatalog(access);
      expect(calls).toEqual(["GET", "PATCH", "GET"]);
      expect(localCatalog$.dirty.get()).toBe(false);
      expect(sentChapter()).toBe(6);
    });

    it("sends nothing back that a read alone brings", async () => {
      // Another app emptied the catalog: the device keeps its copy, unsent.
      await pull(access);
      gistFile = serializeCatalog(catalog());
      await syncCatalog(access);
      expect(calls).not.toContain("PATCH");
      expect(localCatalog$.dirty.get()).toBe(false);
    });

    it("keeps a failed sync's reason until one lands", async () => {
      offline = true;
      await syncCatalog(access);
      expect(localCatalog$.error.get()?.kind).toBe("offline");
      expect(localCatalog$.lastSync.get()).toBeUndefined();
      offline = false;
      await syncCatalog(access);
      expect(localCatalog$.error.get()).toBeUndefined();
    });

    it("waits as long as GitHub asks", async () => {
      const ok = globalThis.fetch;
      globalThis.fetch = (async () =>
        new Response("", {
          status: 429,
          headers: { "retry-after": "60" },
        })) as unknown as typeof fetch;
      await pull(access).catch(() => {});
      globalThis.fetch = ok;
      await pull(access);
      await syncCatalog(access);
      expect(calls).toEqual([]);
      expect(localCatalog$.retryAt.get()).toBeGreaterThan(Date.now());
      expect(localCatalog$.lastSync.get()).toBeUndefined();
    });
  });
});
