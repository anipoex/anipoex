import { describe, expect, it } from "bun:test";
import { parseCatalog, parseProgress } from "./files";
import catalogFile from "./fixtures/catalog.json";
import progressFile from "./fixtures/progress.json";
import { inLocalList, localMangas, toLocalManga } from "./to-manga";

const catalog = parseCatalog(JSON.stringify(catalogFile));
const progress = parseProgress(JSON.stringify(progressFile));

describe("toLocalManga", () => {
  it("maps a fixture entry with every field the list reads", () => {
    const entry = catalog.manga.find((m) => m.id === 417346150192);
    if (!entry) throw new Error("fixture entry missing");
    const manga = toLocalManga(entry, progress.manga["417346150192"]);
    expect(manga.key).toBe("local:417346150192");
    expect(manga.media).toMatchObject({
      id: 417346150192,
      title: { userPreferred: "Example 1", english: "Example 1", romaji: null },
      synonyms: ["Example 1 alt 1", "Example 1 alt 2", "Example 1 alt 3"],
      coverImage: { large: "https://example.com/covers/1-large.jpg" },
      status: "RELEASING",
      mediaListEntry: { status: "CURRENT", progress: 248 },
    });
    expect(manga.media.genres).toContain("Shounen");
    expect(manga.fields).toEqual({ progress: 248, updatedAt: 1787291001 });
    expect(manga.lists).toEqual([]);
  });

  it("reads custom lists, scores and drops values of the wrong type", () => {
    const manga = toLocalManga(
      {
        id: 5,
        title: { userPreferred: "Example" },
        status: "BOGUS",
        genres: [1, "Drama"],
      },
      {
        updatedAt: 0,
        status: "PLANNING",
        score: 80,
        customLists: { Favorites: true, Old: false },
      },
    );
    expect(manga.media.status).toBeNull();
    expect(manga.media.genres).toEqual(["Drama"]);
    expect(manga.fields).toEqual({ progress: 0, score: 80 });
    expect(inLocalList(manga, "favorites")).toBe(true);
    expect(inLocalList(manga, "Old")).toBe(false);
  });

  it("has no list entry without a status", () => {
    const manga = toLocalManga({ id: 6, title: { userPreferred: "Example" } });
    expect(manga.media.mediaListEntry).toBeNull();
  });
});

describe("localMangas", () => {
  it("lists every catalog manga, leaving other apps' progress keys out", () => {
    const withTracker = {
      ...progress,
      manga: {
        ...progress.manga,
        "source-1:abc": { updatedAt: 1, progress: 3 },
      },
    };
    const list = localMangas(catalog, withTracker);
    expect(list.length).toBe(catalog.manga.length);
    expect(list.every((m) => m.key.startsWith("local:"))).toBe(true);
  });

  it("returns the same objects when a pull changed nothing", () => {
    const first = localMangas(catalog, progress);
    const again = localMangas(
      parseCatalog(JSON.stringify(catalogFile)),
      parseProgress(JSON.stringify(progressFile)),
    );
    expect(again).toBe(first);
    const edited = parseProgress(JSON.stringify(progressFile));
    edited.manga["46986115"].progress = 162;
    const next = localMangas(catalog, edited);
    expect(next).not.toBe(first);
    const changed = next.filter((m, i) => m !== first[i]).map((m) => m.key);
    expect(changed).toEqual(["local:46986115"]);
  });
});
