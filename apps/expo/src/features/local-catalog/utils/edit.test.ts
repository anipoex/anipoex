import { describe, expect, it } from "bun:test";
import { deleteManga, editManga, restoreManga } from "./edit";
import type { CatalogDoc, ProgressDoc } from "./files";
import { mergeCatalog, mergeProgress, seenOf } from "./merge";

const row = {
  id: 5101,
  title: { userPreferred: "Example" },
  extra: "kept",
  updatedAt: 1,
};
const other = { id: 5102, title: { userPreferred: "Other" }, updatedAt: 1 };
const entry = { status: "PLANNING", progress: 3, trackers: { anilist: "1" } };
const docs = () => ({
  catalog: { updatedAt: 1, manga: [row, other], anime: [] } as CatalogDoc,
  progress: {
    version: 1,
    updatedAt: 1,
    manga: { "5101": { ...entry, updatedAt: 1 } },
    anime: {},
  } as ProgressDoc,
});

describe("editManga", () => {
  it("replaces the row and keeps the progress entry", () => {
    const edited = { ...row, title: { userPreferred: "New" }, updatedAt: 9 };
    const next = editManga(docs(), edited);
    expect(next.catalog.manga).toEqual([edited, other]);
    expect(next.progress).toEqual(docs().progress);
  });
});

describe("deleteManga", () => {
  it("leaves a tombstone and drops the progress entry", () => {
    const deleted = deleteManga(docs(), 5101, 9);
    if (!deleted) throw new Error("not deleted");
    const { removed, ...next } = deleted;
    expect(next.catalog.manga).toEqual([
      { id: 5101, updatedAt: 9, deletedAt: 9 },
      other,
    ]);
    expect(next.progress.manga).toEqual({});
    expect(removed).toEqual({ row, progress: { ...entry, updatedAt: 1 } });
  });

  it("does nothing for a row it doesn't hold", () => {
    expect(deleteManga(docs(), 9999, 9)).toBeUndefined();
  });

  it("is undone with both written back, newer than the tombstone", () => {
    const deleted = deleteManga(docs(), 5101, 9);
    if (!deleted) throw new Error("not deleted");
    const back = restoreManga(deleted, deleted.removed, 12);
    expect(back?.catalog.manga).toEqual([{ ...row, updatedAt: 12 }, other]);
    expect(back?.progress.manga).toEqual({
      "5101": { ...entry, updatedAt: 12 },
    });
  });

  it("isn't undone once the row is live again (a sync brought an edit)", () => {
    const deleted = deleteManga(docs(), 5101, 9);
    if (!deleted) throw new Error("not deleted");
    expect(restoreManga(docs(), deleted.removed, 12)).toBeUndefined();
  });

  it("is undone after the tombstone synced, and the next sync keeps it", () => {
    const deleted = deleteManga(docs(), 5101, 9);
    if (!deleted) throw new Error("not deleted");
    // The gist now holds the tombstone, and the device has read it.
    const gist = { catalog: deleted.catalog, progress: deleted.progress };
    const seen = seenOf(gist.catalog);
    const back = restoreManga(deleted, deleted.removed, 12);
    if (!back) throw new Error("not restored");
    const catalog = mergeCatalog(back.catalog, gist.catalog, seen, 13);
    const progress = mergeProgress(back.progress, gist.progress, catalog);
    expect(catalog.manga).toContainEqual({ ...row, updatedAt: 12 });
    expect(progress.manga["5101"]).toMatchObject({
      progress: 3,
      updatedAt: 12,
    });
  });
});
