import { describe, expect, it } from "bun:test";
import {
  CATALOG_FILE,
  PROGRESS_FILE,
  parseCatalog,
  parseProgress,
  pickFiles,
  serializeCatalog,
  serializeProgress,
} from "./files";

// Shaped like the live files, with titles, links and descriptions replaced.
const fixture = (name: string) =>
  Bun.file(new URL(`./fixtures/${name}`, import.meta.url)).text();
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
      ).manga.map((e) => e.title.userPreferred),
    ).toEqual(["C"]);
    expect(parseCatalog("not json").manga).toEqual([]);
    expect(parseProgress("").manga).toEqual({});
  });

  it("picks the current file names, else the old ones", () => {
    expect(pickFiles([])).toEqual({
      catalog: CATALOG_FILE,
      progress: PROGRESS_FILE,
    });
    expect(
      pickFiles(["app-local-catalog.json", "app-local-progress.json"]),
    ).toEqual({
      catalog: "app-local-catalog.json",
      progress: "app-local-progress.json",
    });
    expect(
      pickFiles([PROGRESS_FILE, "app-local-catalog.json", CATALOG_FILE]),
    ).toEqual({ catalog: CATALOG_FILE, progress: PROGRESS_FILE });
  });
});
