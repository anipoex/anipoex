import { describe, expect, it } from "bun:test";
import {
  type CatalogDoc,
  type CatalogEntry,
  isLive,
  type ProgressDoc,
} from "./files";
import {
  editedHere,
  mergeCatalog,
  mergeProgress,
  sameCatalog,
  sameProgress,
} from "./merge";

const entry = (id: number, updatedAt: number, name = `Example ${id}`) =>
  ({ id, title: { userPreferred: name }, updatedAt }) as CatalogEntry;
const catalog = (...manga: CatalogDoc["manga"]): CatalogDoc => ({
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
// Tombstones stamped near 0 are still recent at this time.
const NOW = 10;
const names = (doc: CatalogDoc) =>
  doc.manga.map((e) => (isLive(e) ? e.title.userPreferred : "removed"));

describe("mergeCatalog", () => {
  it("joins both sides by id", () => {
    const merged = mergeCatalog(catalog(entry(3, 1)), catalog(entry(1, 1)), {});
    expect(merged.manga.map((e) => e.id)).toEqual([1, 3]);
  });

  it("takes the newer edit", () => {
    const remote = catalog(entry(1, 5, "remote"));
    const local = catalog(entry(1, 6, "local"));
    expect(names(mergeCatalog(local, remote, { 1: 5 }))).toEqual(["local"]);
    const older = catalog(entry(1, 4, "local"));
    expect(names(mergeCatalog(older, remote, { 1: 5 }))).toEqual(["remote"]);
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

  it("settles a tie by the entries alone, from either side", () => {
    const a = catalog(entry(1, 5, "Example A"));
    const b = catalog(entry(1, 5, "Example B"));
    expect(names(mergeCatalog(a, b, { 1: 5 }))).toEqual(
      names(mergeCatalog(b, a, { 1: 5 })),
    );
  });

  it("carries a removal as a tombstone that the newer side wins", () => {
    const gone = { id: 1, updatedAt: 6, deletedAt: 6 };
    const removed = mergeCatalog(
      catalog(entry(1, 5)),
      catalog(gone),
      { 1: 6 },
      NOW,
    );
    expect(removed.manga).toEqual([gone]);
    expect(
      mergeCatalog(catalog(gone), catalog(entry(1, 5)), {}, NOW).manga,
    ).toEqual([gone]);
    const edited = mergeCatalog(
      catalog(entry(1, 7)),
      catalog(gone),
      { 1: 6 },
      NOW,
    );
    expect(names(edited)).toEqual(["Example 1"]);
    // At one stamp the entry stays, as a synced record's value does.
    const tie = mergeCatalog(
      catalog(gone),
      catalog(entry(1, 6)),
      { 1: 6 },
      NOW,
    );
    expect(names(tie)).toEqual(["Example 1"]);
  });

  it("drops tombstones once every device has had time to see them", () => {
    const day = 24 * 60 * 60 * 1000;
    const now = 100 * day;
    const old = { id: 1, updatedAt: now - 91 * day, deletedAt: now - 91 * day };
    const recent = {
      id: 2,
      updatedAt: now - 89 * day,
      deletedAt: now - 89 * day,
    };
    const merged = mergeCatalog(catalog(), catalog(old, recent), {}, now);
    expect(merged.manga).toEqual([recent]);
  });

  it("keeps old tombstones when they are all the catalog has", () => {
    const day = 24 * 60 * 60 * 1000;
    const old = { id: 1, updatedAt: 1, deletedAt: 1 };
    const merged = mergeCatalog(catalog(), catalog(old), {}, 200 * day);
    expect(merged.manga).toEqual([old]);
    const kept = mergeProgress(
      progress({}),
      progress({ "1": { progress: 1, updatedAt: 1 } }),
      merged,
    );
    expect(kept.manga).toEqual({});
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

describe("editedHere", () => {
  it("finds entries new, edited or removed since the last read", () => {
    const gone = { id: 3, updatedAt: 1, deletedAt: 6 };
    const local = catalog(entry(1, 1), entry(2, 5), gone, entry(4, 1));
    expect(editedHere(local, { 1: 1, 2: 1, 3: 1 }).map((e) => e.id)).toEqual([
      2, 3, 4,
    ]);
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

  it("drops the progress of a removed entry's tombstone", () => {
    const merged = mergeProgress(
      progress({}),
      progress({ "1": { progress: 1, updatedAt: 1 } }),
      catalog({ id: 1, updatedAt: 2, deletedAt: 2 }),
    );
    expect(merged.manga).toEqual({});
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

describe("moves", () => {
  const moved = (id: number, at: number) => ({
    id,
    updatedAt: at,
    deletedAt: at,
    movedTo: "mangaupdates:9",
  });

  it("keeps a moved row's tombstone and its pointer", () => {
    const merged = mergeCatalog(catalog(moved(1, 5)), catalog(entry(1, 1)), {
      1: 1,
    });
    expect(merged.manga).toEqual([moved(1, 5)]);
  });

  it("never brings a moved row back, even edited later elsewhere", () => {
    const local = catalog(entry(1, 9, "edited"));
    expect(mergeCatalog(local, catalog(moved(1, 5)), { 1: 1 }).manga).toEqual([
      moved(1, 5),
    ]);
    expect(mergeCatalog(catalog(moved(1, 5)), local, { 1: 1 }).manga).toEqual([
      moved(1, 5),
    ]);
  });

  const gone = { updatedAt: 5, deletedAt: 5, movedTo: "123" };
  const live = { updatedAt: 9, status: "CURRENT", progress: 3 };

  it("keeps a tracker key's move over a later edit on either side", () => {
    const cat = catalog(entry(1, 1));
    const a = progress({ "mangaupdates:9": gone });
    const b = progress({ "mangaupdates:9": live });
    expect(mergeProgress(a, b, cat, NOW).manga["mangaupdates:9"]).toEqual(gone);
    expect(mergeProgress(b, a, cat, NOW).manga["mangaupdates:9"]).toEqual(gone);
  });

  it("lets a save made over the move beat it, on both sides", () => {
    const cat = catalog(entry(1, 1));
    const again = { ...live, revives: 5 };
    const a = progress({ "mangaupdates:9": gone });
    const b = progress({ "mangaupdates:9": again });
    expect(mergeProgress(a, b, cat, NOW).manga["mangaupdates:9"]).toEqual(
      again,
    );
    expect(mergeProgress(b, a, cat, NOW).manga["mangaupdates:9"]).toEqual(
      again,
    );
  });

  it("drops a tracker key's tombstone after 90 days", () => {
    const cat = catalog(entry(1, 1));
    const later = 5 + 91 * 24 * 60 * 60 * 1000;
    const doc = progress({ "mangaupdates:9": gone });
    expect(mergeProgress(doc, doc, cat, later).manga).toEqual({});
    expect(mergeProgress(doc, doc, cat, NOW).manga).toEqual({
      "mangaupdates:9": gone,
    });
  });
});
