import { describe, expect, test } from "bun:test";
import { MediaFormat } from "@/graphql/types.generated";
import { originLine, titleRows } from "./utils";

describe("originLine", () => {
  test("names the kind by country", () => {
    expect(
      originLine({ format: MediaFormat.Manga, countryOfOrigin: "KR" }),
    ).toBe("Manhwa · South Korea");
    expect(
      originLine({ format: MediaFormat.Manga, countryOfOrigin: "TW" }),
    ).toBe("Manhua · Taiwan");
  });

  test("a novel or a one shot says so", () => {
    expect(
      originLine({ format: MediaFormat.Novel, countryOfOrigin: "JP" }),
    ).toBe("Light novel · Japan");
    expect(
      originLine({ format: MediaFormat.OneShot, countryOfOrigin: "KR" }),
    ).toBe("One shot · South Korea");
  });

  test("another country or none leaves the country out", () => {
    expect(
      originLine({ format: MediaFormat.Manga, countryOfOrigin: "FR" }),
    ).toBe("Manga");
    expect(originLine({})).toBe("");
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
