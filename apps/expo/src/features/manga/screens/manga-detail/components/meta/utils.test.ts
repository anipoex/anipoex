import { describe, expect, test } from "bun:test";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { MediaFormat } from "@/graphql/types.generated";
import { metaLines, origin, titleRows } from "./utils";

describe("origin", () => {
  test("names the kind by country", () => {
    expect(
      origin({ format: MediaFormat.Manga, countryOfOrigin: "KR" }),
    ).toEqual({ kind: "Manhwa", country: "South Korea" });
    expect(
      origin({ format: MediaFormat.Manga, countryOfOrigin: "TW" }),
    ).toEqual({ kind: "Manhua", country: "Taiwan" });
  });

  test("a novel or a one shot says so", () => {
    expect(
      origin({ format: MediaFormat.Novel, countryOfOrigin: "JP" }),
    ).toEqual({ kind: "Light novel", country: "Japan" });
    expect(
      origin({ format: MediaFormat.OneShot, countryOfOrigin: "KR" }),
    ).toEqual({ kind: "One shot", country: "South Korea" });
  });

  test("another country or none leaves the country out", () => {
    expect(
      origin({ format: MediaFormat.Manga, countryOfOrigin: "FR" }),
    ).toEqual({ kind: "Manga", country: undefined });
    expect(origin({})).toEqual({ kind: undefined, country: undefined });
  });
});

describe("titleRows", () => {
  test("the preferred title first, named by its field, then the rest once", () => {
    expect(
      titleRows({
        title: {
          userPreferred: "Kimetsu no Yaiba",
          english: "Demon Slayer",
          romaji: "Kimetsu no Yaiba",
          native: "鬼滅の刃",
        },
        synonyms: [
          "KIMETSU NO YAIBA",
          "Demon Slayer",
          "Blade of Demon Destruction",
          null,
        ],
      }),
    ).toEqual([
      { label: "Romaji", title: "Kimetsu no Yaiba" },
      { label: "English", title: "Demon Slayer" },
      { label: "Native", title: "鬼滅の刃" },
      { label: "Also known as", title: "Blade of Demon Destruction" },
    ]);
  });

  test("no titles, no rows", () => {
    expect(titleRows({ title: null, synonyms: null })).toEqual([]);
  });
});

describe("metaLines", () => {
  test("every manga names its source on a line of its own", () => {
    const local = {
      local: true,
      format: MediaFormat.Manga,
      countryOfOrigin: "KR",
    } as MangaDetail;
    expect(metaLines(local)).toMatchObject({
      source: { name: "Local", logo: undefined },
      kind: "Manhwa",
    });
    const anilist = metaLines({ ...local, local: false }).source;
    expect(anilist?.name).toBe("AniList");
    expect(anilist?.logo?.uri).toStartWith("data:image/png;base64,");
    const tracked = metaLines({ ...local, key: "mangaupdates:55808135203" });
    expect(tracked.source?.name).toBe("MangaUpdates");
    expect(tracked.source?.logo).toBeDefined();
    expect(tracked.kind).toBe("Manhwa");
  });
});
