import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { Glob } from "bun";
import {
  anilistIdOf,
  keyParts,
  mangaHref,
  mangaKey,
  mangaLink,
  parseMangaKey,
  pathSafeKey,
  routeMangaKey,
  upgradeMangaPath,
} from "./manga-key";

const UUID = "0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0";

describe("mangaKey", () => {
  test("an AniList key is the bare id", () => {
    expect(mangaKey("anilist", 151460)).toBe("151460");
  });

  test("any other key names its source", () => {
    expect(mangaKey("local", "417346150192")).toBe("local:417346150192");
    expect(mangaKey("mangaupdates", "73215734391")).toBe(
      "mangaupdates:73215734391",
    );
  });
});

test("mangaKey refuses an id its route couldn't hold", () => {
  expect(() => mangaKey("anilist", Number.NaN)).toThrow();
  expect(() => mangaKey("local", "a/b")).toThrow();
});

describe("round trips", () => {
  const keys = [
    mangaKey("anilist", 1),
    mangaKey("local", "1091610978332"),
    // MangaUpdates ids pass 2^32, so they stay strings.
    mangaKey("mangaupdates", "73215734391"),
    mangaKey("myanimelist", UUID),
  ];

  test.each(keys)("%s parses back to itself", (key) => {
    expect(parseMangaKey(key)).toBe(key);
  });

  test.each(keys)("%s survives its route", (key) => {
    const { source, id } = keyParts(key);
    expect(routeMangaKey(source, id)).toBe(key);
    expect(mangaHref(key)).toBe(`/manga/${source}/${id}`);
  });
});

describe("parseMangaKey", () => {
  test.each([
    "",
    "0",
    "-1",
    "1.5",
    "1e3",
    "abc",
    "anilist:1",
    "other:1",
    "local:",
    ":1",
    "local:a/b",
    "local:a:b",
    "local:.",
    "local:..",
    "local:a.",
    "99999999999",
  ])("refuses %p", (raw) => {
    expect(parseMangaKey(raw)).toBeNull();
  });
});

test("routeMangaKey refuses an unknown source or a bad id", () => {
  expect(routeMangaKey("other", "1")).toBeNull();
  expect(routeMangaKey("anilist", "local:1")).toBeNull();
  expect(routeMangaKey("local", "")).toBeNull();
});

test("anilistIdOf is null for any other source", () => {
  expect(anilistIdOf(mangaKey("anilist", 151460))).toBe(151460);
  expect(anilistIdOf(mangaKey("local", "151460"))).toBeNull();
  expect(anilistIdOf(mangaKey("mangaupdates", "1"))).toBeNull();
});

test("mangaHref links a page under the detail", () => {
  expect(mangaHref(mangaKey("anilist", 12), "reader")).toBe(
    "/manga/anilist/12/reader",
  );
  expect(mangaHref(mangaKey("local", "7"), "sources")).toBe(
    "/manga/local/7/sources",
  );
});

test("mangaLink is the app's deep link to the detail", () => {
  expect(mangaLink(mangaKey("anilist", 12))).toBe("anipoex://manga/anilist/12");
  expect(mangaLink(mangaKey("local", "12"))).toBe("anipoex://manga/local/12");
});

test("pathSafeKey leaves an AniList id as it is and drops the colon", () => {
  expect(pathSafeKey(mangaKey("anilist", 12))).toBe("12");
  expect(pathSafeKey(mangaKey("local", "123"))).toBe("local_123");
  expect(pathSafeKey(mangaKey("myanimelist", UUID))).not.toContain(":");
});

test("upgradeMangaPath moves only an old AniList path", () => {
  expect(upgradeMangaPath("/manga/12")).toBe("/manga/anilist/12");
  expect(upgradeMangaPath("/manga/12/sources?expanded=1")).toBe(
    "/manga/anilist/12/sources?expanded=1",
  );
  expect(upgradeMangaPath("/manga/anilist/12")).toBe("/manga/anilist/12");
  expect(upgradeMangaPath("/manga/history")).toBe("/manga/history");
  expect(upgradeMangaPath("/manga/12abc")).toBe("/manga/12abc");
});

test("app links to a manga go through mangaHref", async () => {
  // An app path or deep link, not a site's URL (`anilist.co/manga/${…}`).
  const built = /(?<![\w.])\/manga\/\$\{/;
  const src = join(import.meta.dir, "../../..");
  const offenders: string[] = [];
  let scanned = 0;
  for await (const file of new Glob("**/*.{ts,tsx}").scan(src)) {
    if (file.endsWith("manga-key.ts") || file.endsWith(".test.ts")) continue;
    scanned++;
    if (built.test(await Bun.file(join(src, file)).text()))
      offenders.push(file);
  }
  expect(scanned).toBeGreaterThan(100);
  expect(offenders).toEqual([]);
});
