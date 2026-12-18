import { describe, expect, it } from "bun:test";
import type { MangaSearchQuery } from "@/features/manga/graphql/manga-search.generated";
import { anilistTwin } from "./anilist-twin";

type Hit = NonNullable<NonNullable<MangaSearchQuery["Page"]>["media"]>[number];

const hit = (english: string, synonyms: string[] = []) =>
  ({
    id: 30002,
    title: { userPreferred: english, english, romaji: null, native: null },
    synonyms,
    mediaListEntry: null,
  }) as unknown as NonNullable<Hit>;

describe("anilistTwin", () => {
  it("takes the top hit when a title matches, case and punctuation aside", () => {
    const top = hit("Example: The Title");
    expect(anilistTwin([top], ["example the title"])).toBe(top);
  });

  it("takes a synonym on either side", () => {
    const top = hit("Example", ["Other Example"]);
    expect(anilistTwin([top], ["OTHER EXAMPLE"])).toBe(top);
    expect(anilistTwin([top], ["Nope", "Example"])).toBe(top);
  });

  it("ignores a hit that only looks alike, or one past the top", () => {
    expect(anilistTwin([hit("Example 2")], ["Example"])).toBeUndefined();
    expect(
      anilistTwin([hit("A"), hit("Example")], ["Example"]),
    ).toBeUndefined();
    expect(anilistTwin([], ["Example"])).toBeUndefined();
  });
});
