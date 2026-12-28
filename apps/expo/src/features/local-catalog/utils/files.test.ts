import { describe, expect, it } from "bun:test";
import {
  type CatalogEntry,
  isLive,
  newLocalId,
  parseCatalog,
  parseProgress,
  patchCatalog,
  serializeCatalog,
  serializeProgress,
} from "./files";

// Shaped like the live files, with titles, links and descriptions replaced.
const fixture = (name: string) =>
  Bun.file(new URL(`./fixtures/${name}`, import.meta.url)).text();
const entry = (id: number) =>
  ({
    id,
    title: { userPreferred: `Example ${id}` },
    updatedAt: 1,
  }) as CatalogEntry;
const catalogFile = await fixture("catalog.json");
const progressFile = await fixture("progress.json");

describe("local catalog files", () => {
  it("writes today's files back byte for byte", () => {
    expect(serializeCatalog(parseCatalog(catalogFile))).toBe(catalogFile);
    expect(serializeProgress(parseProgress(progressFile))).toBe(progressFile);
  });

  it("keeps fields and keys it doesn't know", () => {
    const catalog = parseCatalog(
      JSON.stringify({
        version: 2,
        updatedAt: 5,
        manga: [{ id: 1, title: { english: "Example" }, trackers: { b: 2 } }],
        anime: [{ id: 9, title: "Example Anime" }],
        lists: [{ name: "A list" }],
      }),
    );
    const back = JSON.parse(serializeCatalog(catalog));
    expect(back.manga[0].trackers).toEqual({ b: 2 });
    expect(back.anime[0].title.userPreferred).toBe("Example Anime");
    expect(back.lists).toEqual([{ name: "A list" }]);

    const progress = parseProgress(
      JSON.stringify({
        version: 1,
        updatedAt: 5,
        manga: {
          "1": { progress: 3, updatedAt: 4, notes: "x" },
          "source-1:abc": { progress: 7, updatedAt: 4, trackers: { z: 1 } },
        },
        anime: {},
        other: true,
      }),
    );
    const again = JSON.parse(serializeProgress(progress));
    expect(again.manga["1"].notes).toBe("x");
    expect(again.manga["source-1:abc"]).toEqual({
      progress: 7,
      trackers: { z: 1 },
      updatedAt: 4,
    });
    expect(again.other).toBe(true);
  });

  it("writes keys in the extension's order, without nulls or a zero score", () => {
    const catalog = parseCatalog(
      JSON.stringify({
        manga: [{ status: "X", title: { native: "N" }, id: 2, banner: null }],
      }),
    );
    expect(serializeCatalog(catalog)).toBe(
      JSON.stringify(
        {
          version: 2,
          updatedAt: 0,
          manga: [
            {
              id: 2,
              title: { native: "N", userPreferred: "N" },
              status: "X",
            },
          ],
          anime: [],
        },
        null,
        2,
      ),
    );
    const progress = parseProgress(
      JSON.stringify({
        manga: {
          "source-1:b": { updatedAt: 1 },
          "10": { updatedAt: 1, score: 0, status: null },
          "9": { updatedAt: 1, scoreRaw: 80 },
        },
      }),
    );
    expect(JSON.parse(serializeProgress(progress)).manga).toEqual({
      "9": { score: 80, updatedAt: 1 },
      "10": { updatedAt: 1 },
      "source-1:b": { updatedAt: 1 },
    });
    expect(Object.keys(JSON.parse(serializeProgress(progress)).manga)).toEqual([
      "9",
      "10",
      "source-1:b",
    ]);
  });

  it("skips entries without an id or a title, and reads the old array", () => {
    expect(
      parseCatalog(
        JSON.stringify([
          { id: 1, title: "A" },
          { id: 0, title: "B" },
          { id: 2 },
          { id: 3, title: { userPreferred: 5 } },
          { id: 1, title: "C" },
        ]),
      ).manga.map((e) => (isLive(e) ? e.title.userPreferred : "removed")),
    ).toEqual(["C"]);
    expect(parseCatalog("not json").manga).toEqual([]);
    expect(parseProgress("").manga).toEqual({});
  });

  it("keeps a removed entry's tombstone and writes it back as it was", () => {
    const text = serializeCatalog({
      updatedAt: 1,
      manga: [{ id: 4, updatedAt: 5, deletedAt: 5 }],
      anime: [],
    });
    expect(parseCatalog(text).manga).toEqual([
      { id: 4, updatedAt: 5, deletedAt: 5 },
    ]);
    expect(serializeCatalog(parseCatalog(text))).toBe(text);
  });

  it("reads a bad removal time as no removal, and a repeated id by its last", () => {
    const rows = parseCatalog(
      JSON.stringify({
        manga: [
          { id: 1, title: "A", updatedAt: 3, deletedAt: "5" },
          { id: "2", title: "B", updatedAt: 3 },
          { id: "2", updatedAt: 4, deletedAt: 4, extra: "kept" },
          { id: 3, updatedAt: 5, deletedAt: 5 },
          { id: 3, title: "C", updatedAt: 9 },
        ],
      }),
    ).manga;
    expect(rows).toEqual([
      { id: 1, title: { userPreferred: "A", english: "A" }, updatedAt: 3 },
      { id: 2, updatedAt: 4, deletedAt: 4, extra: "kept" },
      { id: 3, title: { userPreferred: "C", english: "C" }, updatedAt: 9 },
    ]);
  });

  it("patches only the given rows into the file, leaving the rest as it is", () => {
    const raw = JSON.stringify(
      {
        version: 2,
        updatedAt: 1,
        manga: [
          { id: 1, title: "Kept as a string", updatedAt: 1 },
          { id: 5, title: {}, note: "unreadable" },
          { id: 9, title: { userPreferred: "Old" }, updatedAt: 1 },
        ],
        anime: [{ id: 2, title: "An anime" }],
      },
      null,
      2,
    );
    const text = patchCatalog(
      raw,
      [
        { id: 9, updatedAt: 4, deletedAt: 4 },
        { id: 3, title: { userPreferred: "New" }, updatedAt: 4 },
      ],
      4,
    );
    const doc = JSON.parse(text);
    expect(Object.keys(doc)).toEqual([
      "version",
      "updatedAt",
      "manga",
      "anime",
    ]);
    expect(doc.updatedAt).toBe(4);
    expect(doc.manga).toEqual([
      { id: 1, title: "Kept as a string", updatedAt: 1 },
      { id: 3, title: { userPreferred: "New" }, updatedAt: 4 },
      { id: 5, title: {}, note: "unreadable" },
      { id: 9, deletedAt: 4, updatedAt: 4 },
    ]);
    expect(doc.anime).toEqual([{ id: 2, title: "An anime" }]);
    expect(JSON.parse(patchCatalog("", [], 1))).toEqual({
      version: 2,
      updatedAt: 1,
      manga: [],
      anime: [],
    });
  });

  it("gives a new manga an id no entry, tombstone or progress key holds", () => {
    const taken = [3, 4, 5];
    // The first three draws land on 3, 4 and 5.
    const rand = [2.5, 3.5, 4.5, 0.5].map((k) =>
      k < 1 ? k : k / (2 ** 40 - 1),
    );
    const id = newLocalId(
      {
        updatedAt: 0,
        manga: [entry(3), { id: 4, updatedAt: 1, deletedAt: 1 }],
        anime: [],
      },
      { version: 1, updatedAt: 0, manga: { "5": { updatedAt: 1 } }, anime: {} },
      () => rand.shift() ?? 0,
    );
    expect(taken).not.toContain(id);
    expect(id).toBe(1 + Math.floor(0.5 * (2 ** 40 - 1)));
    expect(newLocalId(undefined, undefined, () => 0.999999999999)).toBeLessThan(
      2 ** 40,
    );
  });

  it("reads nothing more from an empty progress file", () => {
    expect(parseProgress("").manga).toEqual({});
  });
});
