import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { observable } from "@legendapp/state";
import { CATALOG_FILE } from "../utils/files";

mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));
const github$ = observable({ token: undefined as string | undefined });
mock.module("@/features/sync/state/github", () => ({ github$ }));
let syncs = 0;
const syncState$ = observable({
  targets: { gist: { lastSync: undefined as number | undefined } },
});
mock.module("@/features/sync/state/engine", () => ({
  requestSync: async () => void syncs++,
  syncState$,
}));

let gists: unknown[] = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async () =>
  Response.json(gists)) as unknown as typeof fetch;
afterAll(() => {
  globalThis.fetch = realFetch;
});

const { settings$ } = await import("@/state/settings");
const { catalogSearch$, findCatalog, stopCatalog } = await import("./binding");
const { localCatalog$ } = await import("./local-catalog");

const gist = (id: string) => ({
  id,
  description: `Catalog ${id}`,
  files: { [CATALOG_FILE]: {} },
});
const gistId = () => settings$.localCatalog.gistId.peek();

describe("binding the catalog gist", () => {
  beforeEach(() => {
    github$.token.set(undefined);
    syncState$.targets.gist.lastSync.set(undefined);
    settings$.localCatalog.set({});
    catalogSearch$.found.set(undefined);
    syncs = 0;
  });

  it("binds the one gist found after GitHub's first sync, and syncs", async () => {
    gists = [gist("a"), { id: "x", files: { "notes.md": {} } }];
    github$.token.set("t");
    await Bun.sleep(0);
    // Another device's choice may still be on its way.
    expect(gistId()).toBeUndefined();
    syncState$.targets.gist.lastSync.set(1);
    await Bun.sleep(0);
    expect(gistId()).toBe("a");
    // Its name shows before the first read lands.
    expect(localCatalog$.name.peek()).toBe("Catalog a");
    expect(syncs).toBe(1);
  });

  it("keeps a choice that arrived while it looked", async () => {
    gists = [gist("a")];
    github$.token.set("t");
    const looking = findCatalog();
    settings$.localCatalog.gistId.set(null);
    await looking;
    expect(gistId()).toBeNull();
  });

  it("looks again after Stop using when asked, and offers several", async () => {
    gists = [gist("a"), gist("b")];
    github$.token.set("t");
    settings$.localCatalog.gistId.set(null);
    await findCatalog(true);
    expect(gistId()).toBeUndefined();
    expect(catalogSearch$.found.peek()?.length).toBe(2);
  });

  it("leaves it unbound when none or several are found", async () => {
    gists = [gist("a"), gist("b")];
    github$.token.set("t");
    await findCatalog();
    expect(gistId()).toBeUndefined();
    expect(catalogSearch$.found.peek()?.map((g) => g.id)).toEqual(["a", "b"]);
    gists = [];
    await findCatalog();
    expect(catalogSearch$.found.peek()).toEqual([]);
  });

  it("forgets the device's copy when stopped or GitHub disconnects", async () => {
    settings$.localCatalog.gistId.set("a");
    github$.token.set("t");
    localCatalog$.etag.set('"v"');
    stopCatalog();
    expect(gistId()).toBeNull();
    expect(localCatalog$.etag.peek()).toBeUndefined();
    // Turned off: no look on its own.
    expect(catalogSearch$.looking.peek()).toBe(false);

    settings$.localCatalog.gistId.set("a");
    localCatalog$.etag.set('"v"');
    github$.token.set(undefined);
    expect(localCatalog$.etag.peek()).toBeUndefined();
    expect(gistId()).toBe("a");
  });
});
