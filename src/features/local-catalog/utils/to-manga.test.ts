import { describe, expect, it } from "bun:test";
import { UserTitleLanguage } from "@/graphql/types.generated";
import { isLive, parseCatalog, parseProgress } from "./files";
import catalogFile from "./fixtures/catalog.json";
import progressFile from "./fixtures/progress.json";
import { holderOf, inLocalList, localMangas, toLocalManga } from "./to-manga";

const catalog = parseCatalog(JSON.stringify(catalogFile));
const progress = parseProgress(JSON.stringify(progressFile));

describe("toLocalManga", () => {
  it("maps a fixture entry with every field the list reads", () => {
    const entry = catalog.manga
      .filter(isLive)
      .find((m) => m.id === 417346150192);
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
  it("shows the titles again when the title language changes", () => {
    const doc = parseCatalog(
      JSON.stringify({
        manga: [{ id: 1, title: { english: "E", romaji: "R" } }],
      }),
    );
    const shown = (language?: UserTitleLanguage) =>
      localMangas(doc, undefined, undefined, language)[0]?.media.title
        ?.userPreferred;
    expect(shown()).toBe("R");
    expect(shown(UserTitleLanguage.English)).toBe("E");
  });

  it("lists every catalog manga, leaving other apps' progress keys out", () => {
    const withTracker = {
      ...progress,
      manga: {
        ...progress.manga,
        "source-1:abc": { updatedAt: 1, progress: 3 },
      },
    };
    const removed = { id: 999, updatedAt: 1, deletedAt: 1 };
    const withRemoved = { ...catalog, manga: [...catalog.manga, removed] };
    const list = localMangas(withRemoved, withTracker);
    expect(list.length).toBe(catalog.manga.length);
    expect(list.every((m) => m.key.startsWith("local:"))).toBe(true);
  });

  it("adds tracked manga after the catalog's, from their entries", () => {
    const withTracked = {
      ...progress,
      manga: {
        ...progress.manga,
        "mangaupdates:55808135203": { status: "PLANNING", updatedAt: 1 },
        "myanimelist:7": { status: "PLANNING", updatedAt: 1 },
        "mangaupdates:4": { updatedAt: 1, deletedAt: 1, movedTo: "123" },
      },
    };
    const named = { "55808135203": "Example Tracked" };
    const list = localMangas(catalog, withTracked, {
      sources: [named],
      entry: (tracker, id) => ({
        id: Number(id),
        title: { userPreferred: `${tracker} ${named[id as "55808135203"]}` },
      }),
    });
    expect(list.length).toBe(catalog.manga.length + 1);
    expect(list.at(-1)?.key).toBe("mangaupdates:55808135203");
    expect(list.at(-1)?.media).toMatchObject({
      id: 55808135203,
      title: { userPreferred: "mangaupdates Example Tracked" },
      mediaListEntry: { status: "PLANNING" },
    });
  });

  it("re-lists when the tracked entries change, keeping the rest", () => {
    const withTracked = {
      ...progress,
      manga: {
        ...progress.manga,
        "mangaupdates:9": { status: "PLANNING", updatedAt: 1 },
      },
    };
    const named = (title: string) => ({
      sources: [{ title }],
      entry: (_: string, id: string) => ({
        id: Number(id),
        title: { userPreferred: title },
      }),
    });
    const before = localMangas(catalog, withTracked, named("Old"));
    const after = localMangas(catalog, withTracked, named("New"));
    expect(after.at(-1)?.media.title?.userPreferred).toBe("New");
    expect(after.slice(0, -1)).toEqual(before.slice(0, -1));
    expect(after.slice(0, -1).every((m, i) => m === before[i])).toBe(true);
    expect(localMangas(catalog, withTracked)).toHaveLength(
      catalog.manga.length,
    );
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

describe("holderOf", () => {
  const catalog = parseCatalog(
    JSON.stringify({
      manga: [
        { id: 1, title: { english: "Example" }, trackers: { mangaupdates: 7 } },
        { id: 2, title: { english: "Example Two" } },
      ],
    }),
  );
  const progress = parseProgress(
    JSON.stringify({
      manga: {
        "2": {
          status: "PLANNING",
          progress: 0,
          trackers: { mangaupdates: "8" },
        },
        "mangaupdates:9": { status: "PLANNING", progress: 0 },
      },
    }),
  );
  const list = localMangas(catalog, progress, {
    sources: [{}],
    entry: (_tracker, id) => ({
      id: Number(id),
      title: { english: `Series ${id}` },
    }),
  });

  it("finds a series' own entry, or the local manga naming it", () => {
    expect(holderOf(list, progress, "mangaupdates:9")?.key).toBe(
      "mangaupdates:9",
    );
    expect(holderOf(list, progress, "mangaupdates:7")?.key).toBe("local:1");
    expect(holderOf(list, progress, "mangaupdates:8")?.key).toBe("local:2");
    expect(holderOf(list, progress, "mangaupdates:10")).toBeUndefined();
  });
});
