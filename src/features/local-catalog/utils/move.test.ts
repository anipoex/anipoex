import { describe, expect, it } from "bun:test";
import type { CatalogDoc, ProgressDoc } from "./files";
import { moveEntry } from "./move";

const row = { id: 7, title: { userPreferred: "Example" }, updatedAt: 1 };
const docs = (
  manga: ProgressDoc["manga"],
  rows: CatalogDoc["manga"] = [row],
) => ({
  catalog: { updatedAt: 0, manga: rows, anime: [] },
  progress: { version: 1, updatedAt: 0, manga, anime: {} },
});
const reading = {
  status: "CURRENT",
  progress: 42,
  updatedAt: 1,
  trackers: { mangaupdates: "9" },
  notes: "another app's",
};

describe("moveEntry", () => {
  it("moves a local row to MangaUpdates", () => {
    const next = moveEntry(
      docs({ 7: reading }),
      "local:7",
      "mangaupdates:9",
      5,
    );
    expect(next?.catalog.manga).toEqual([
      { id: 7, updatedAt: 5, deletedAt: 5, movedTo: "mangaupdates:9" },
    ]);
    expect(next?.progress.manga).toEqual({
      "mangaupdates:9": { ...reading, updatedAt: 5 },
    });
  });

  it("moves a local row to AniList: only the tombstone, AniList has the rest", () => {
    const next = moveEntry(docs({ 7: reading }), "local:7", "123", 5);
    expect(next?.catalog.manga).toEqual([
      { id: 7, updatedAt: 5, deletedAt: 5, movedTo: "123" },
    ]);
    expect(next?.progress.manga).toEqual({});
  });

  it("leaves a tracker key's tombstone in the progress file", () => {
    const from = { "mangaupdates:9": reading };
    const next = moveEntry(docs(from), "mangaupdates:9", "123", 5);
    expect(next?.progress.manga).toEqual({
      "mangaupdates:9": { updatedAt: 5, deletedAt: 5, movedTo: "123" },
    });
    expect(next?.catalog.manga).toEqual([row]);
  });

  it("keeps the target's list data when asked, with both sides' ids", () => {
    const target = {
      status: "PLANNING",
      progress: 1,
      updatedAt: 2,
      trackers: { mangaupdates: "9" },
    };
    const start = docs({
      7: { ...reading, trackers: { anilist: "123" } },
      "mangaupdates:9": target,
    });
    const next = moveEntry(start, "local:7", "mangaupdates:9", 5, "to");
    expect(next?.progress.manga["mangaupdates:9"]).toEqual({
      ...target,
      updatedAt: 5,
      trackers: { anilist: "123", mangaupdates: "9" },
    });
  });

  it("marks an entry made over a moved target's tombstone", () => {
    const start = docs({
      7: reading,
      "mangaupdates:9": { updatedAt: 2, deletedAt: 2, movedTo: "123" },
    });
    const next = moveEntry(start, "local:7", "mangaupdates:9", 5);
    expect(next?.progress.manga["mangaupdates:9"]).toEqual({
      ...reading,
      updatedAt: 5,
      revives: 2,
    });
  });

  it("refuses a manga already moved or gone", () => {
    const tomb = { id: 7, updatedAt: 2, deletedAt: 2 };
    expect(moveEntry(docs({}, [tomb]), "local:7", "123", 5)).toBeUndefined();
    expect(moveEntry(docs({}, []), "mangaupdates:9", "123", 5)).toBeUndefined();
  });
});
