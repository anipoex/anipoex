import { describe, expect, it } from "bun:test";
import type { CatalogDoc, CatalogEntry, ProgressDoc } from "./files";
import {
  mergeCatalog,
  mergeProgress,
  sameCatalog,
  sameProgress,
} from "./merge";

const entry = (id: number, updatedAt: number, name = `Example ${id}`) =>
  ({ id, title: { userPreferred: name }, updatedAt }) as CatalogEntry;
const catalog = (...manga: CatalogEntry[]): CatalogDoc => ({
  updatedAt: 0,
  manga,
  anime: [],
});
const progress = (manga: ProgressDoc["manga"]): ProgressDoc => ({
  version: 1,
  updatedAt: 0,
  manga,
  anime: {},
});
const names = (doc: CatalogDoc) => doc.manga.map((e) => e.title.userPreferred);

describe("mergeCatalog", () => {
  it("joins both sides by id", () => {
    const merged = mergeCatalog(catalog(entry(3, 1)), catalog(entry(1, 1)), {});
    expect(merged.manga.map((e) => e.id)).toEqual([1, 3]);
  });

  it("takes the newer edit, and this device's on a tie", () => {
    const remote = catalog(entry(1, 5, "remote"), entry(2, 5, "remote"));
    const local = catalog(entry(1, 6, "local"), entry(2, 5, "local"));
    expect(names(mergeCatalog(local, remote, { 1: 5, 2: 5 }))).toEqual([
      "local",
      "local",
    ]);
    const older = catalog(entry(1, 4, "local"));
    expect(names(mergeCatalog(older, remote, { 1: 5 }))).toEqual([
      "remote",
      "remote",
    ]);
  });

  it("drops an id the gist removed, keeps one added here", () => {
    const local = catalog(entry(1, 1), entry(2, 1), entry(3, 1));
    const remote = catalog(entry(1, 1));
    // 2 was in the last read and is gone; 3 was added after it.
    const merged = mergeCatalog(local, remote, { 1: 1, 2: 1 });
    expect(merged.manga.map((e) => e.id)).toEqual([1, 3]);
  });

  it("drops an id removed here, keeps one the gist added", () => {
    const local = catalog(entry(1, 1));
    const remote = catalog(entry(1, 1), entry(2, 1), entry(3, 1));
    const merged = mergeCatalog(local, remote, { 1: 1, 2: 1 });
    expect(merged.manga.map((e) => e.id)).toEqual([1, 3]);
  });

  it("keeps an entry edited after the other side removed it", () => {
    // Removed on the gist, edited here since the last read: the edit stays.
    const here = mergeCatalog(
      catalog(entry(1, 1), entry(2, 3)),
      catalog(entry(1, 1)),
      { 1: 1, 2: 2 },
    );
    expect(here.manga.map((e) => e.id)).toEqual([1, 2]);
    // Removed here, edited on the gist since: the gist's edit stays.
    const there = mergeCatalog(
      catalog(entry(1, 1)),
      catalog(entry(1, 1), entry(2, 3, "remote")),
      { 1: 1, 2: 2 },
    );
    expect(names(there)).toEqual(["Example 1", "remote"]);
  });

  it("takes the gist's newer edit of an entry both sides have", () => {
    const merged = mergeCatalog(
      catalog(entry(1, 1, "local")),
      catalog(entry(1, 2, "remote")),
      { 1: 1 },
    );
    expect(names(merged)).toEqual(["remote"]);
  });

  it("removes nothing when the gist's catalog is empty", () => {
    const local = catalog(entry(1, 1));
    expect(mergeCatalog(local, catalog(), { 1: 1 }).manga).toHaveLength(1);
  });

  it("keeps the gist's anime and other keys", () => {
    const remote = {
      ...catalog(),
      anime: [entry(9, 1)],
      lists: ["x"],
    } as CatalogDoc;
    const merged = mergeCatalog(catalog(entry(1, 1)), remote, {});
    expect(merged.anime).toEqual([entry(9, 1)]);
    expect(merged.lists).toEqual(["x"]);
  });
});

describe("mergeProgress", () => {
  const ids = catalog(entry(1, 1), entry(2, 1));

  it("takes the newer edit; a tie goes to the higher progress, then here", () => {
    const remote = progress({
      "1": { progress: 5, updatedAt: 10 },
      "2": { progress: 5, updatedAt: 10 },
    });
    const local = progress({
      "1": { progress: 4, updatedAt: 11 },
      "2": { progress: 3, updatedAt: 10, status: "local" },
    });
    const merged = mergeProgress(local, remote, ids);
    expect(merged.manga["1"]?.progress).toBe(4);
    expect(merged.manga["2"]?.progress).toBe(5);

    const even = mergeProgress(
      progress({ "1": { progress: 5, updatedAt: 10, status: "local" } }),
      progress({ "1": { progress: 5, updatedAt: 10, status: "remote" } }),
      ids,
    );
    expect(even.manga["1"]?.status).toBe("local");
  });

  it("drops a removed catalog id and keeps other apps' keys", () => {
    const merged = mergeProgress(
      progress({ "3": { progress: 1, updatedAt: 1 } }),
      progress({
        "1": { progress: 1, updatedAt: 1 },
        "4": { progress: 1, updatedAt: 1 },
        "tracker-1:12345": { progress: 1, updatedAt: 1 },
        "source-1:abc": { progress: 1, updatedAt: 1 },
      }),
      ids,
    );
    expect(Object.keys(merged.manga).sort()).toEqual([
      "1",
      "source-1:abc",
      "tracker-1:12345",
    ]);
  });

  it("never writes other apps' keys from this device", () => {
    const merged = mergeProgress(
      progress({ "source-1:abc": { progress: 9, updatedAt: 99 } }),
      progress({}),
      ids,
    );
    expect(merged.manga).toEqual({});
  });

  it("merges tracked entries per key, as catalog ids", () => {
    const merged = mergeProgress(
      progress({
        "mangaupdates:1": { progress: 3, updatedAt: 20 },
        "mangaupdates:2": { progress: 1, updatedAt: 5 },
        "mangaupdates:3": { progress: 1, updatedAt: 5 },
      }),
      progress({ "mangaupdates:2": { progress: 4, updatedAt: 10 } }),
      ids,
    );
    expect(merged.manga["mangaupdates:1"]?.progress).toBe(3);
    expect(merged.manga["mangaupdates:2"]?.progress).toBe(4);
    expect(merged.manga["mangaupdates:3"]?.progress).toBe(1);
  });

  it("keeps every key when the catalog is empty", () => {
    const merged = mergeProgress(
      progress({ "7": { progress: 1, updatedAt: 1 } }),
      progress({ "8": { progress: 1, updatedAt: 1 } }),
      catalog(),
    );
    expect(Object.keys(merged.manga).sort()).toEqual(["7", "8"]);
  });
});

describe("same docs", () => {
  it("ignores order and the top-level time", () => {
    const a = { ...catalog(entry(2, 1), entry(1, 1)), updatedAt: 5 };
    expect(sameCatalog(a, catalog(entry(1, 1), entry(2, 1)))).toBe(true);
    expect(sameCatalog(a, catalog(entry(1, 1), entry(2, 2)))).toBe(false);
    const p = progress({ "1": { progress: 1, updatedAt: 1 } });
    expect(sameProgress({ ...p, updatedAt: 9 }, p)).toBe(true);
    expect(
      sameProgress(p, progress({ "1": { progress: 2, updatedAt: 1 } })),
    ).toBe(false);
  });
});
