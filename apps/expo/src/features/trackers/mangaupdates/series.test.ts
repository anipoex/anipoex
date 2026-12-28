import { describe, expect, it, mock } from "bun:test";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));

const { getSeries, plainText, searchSeries, toSeries } = await import(
  "./series"
);

const raw = {
  series_id: 55808135203,
  title: "Example",
  url: "https://www.mangaupdates.com/series/abc/example",
  associated: [{ title: "Example Alt" }, { title: " " }],
  description: "<p>Line one<br />line &amp; two</p>",
  image: {
    url: {
      original: "https://cdn.test/a.jpg",
      thumb: "https://cdn.test/a-t.jpg",
    },
  },
  type: "Manhwa",
  year: "2024",
  genres: [{ genre: "Action" }, { genre: "Drama" }],
  status: "45 Chapters (Ongoing)",
  completed: false,
  latest_chapter: 45,
};

describe("toSeries", () => {
  it("keeps the id exact as a string and the text plain", () => {
    expect(toSeries(raw)).toEqual({
      id: "55808135203",
      title: "Example",
      synonyms: ["Example Alt"],
      cover: {
        large: "https://cdn.test/a.jpg",
        medium: "https://cdn.test/a-t.jpg",
      },
      type: "Manhwa",
      completed: false,
      status: "45 Chapters (Ongoing)",
      chapters: null,
      year: 2024,
      genres: ["Action", "Drama"],
      description: "Line one\nline & two",
      url: "https://www.mangaupdates.com/series/abc/example",
    });
  });

  it("counts chapters only once finished, and survives missing fields", () => {
    expect(toSeries({ ...raw, completed: true })?.chapters).toBe(45);
    expect(toSeries({ ...raw, completed: undefined })?.completed).toBeNull();
    const bare = toSeries({ series_id: 65634027388, title: "Example" });
    expect(bare).toMatchObject({
      cover: { large: null, medium: null },
      year: null,
      description: null,
      url: "https://www.mangaupdates.com/series/u5gszng",
    });
    expect(toSeries({ series_id: 1 })).toBeNull();
  });

  it("drops markup but keeps paragraphs", () => {
    expect(plainText("<b>A</b></p><p>B")).toBe("A\n\nB");
    expect(plainText("**Warning:** see *Part 2 (A)*. 2 * 3 * 4")).toBe(
      "Warning: see Part 2 (A). 2 * 3 * 4",
    );
  });
});

describe("requests", () => {
  const answer = (body: unknown, calls: RequestInit[] = []) =>
    (async (_url: string, init: RequestInit) => {
      calls.push(init);
      return new Response(JSON.stringify(body));
    }) as unknown as typeof fetch;

  it("searches by title and pages", async () => {
    const calls: RequestInit[] = [];
    const page = await searchSeries(
      "Example",
      1,
      answer(
        { total_hits: 30, results: [{ record: raw }, { record: {} }] },
        calls,
      ),
    );
    expect(page.series.map((s) => s.id)).toEqual(["55808135203"]);
    expect(page.hasNextPage).toBe(true);
    expect(JSON.parse(String(calls[0]?.body))).toEqual({
      search: "Example",
      stype: "title",
      page: 1,
      perpage: 25,
    });
  });

  it("reads one series, and refuses an id that isn't one", async () => {
    expect((await getSeries("55808135203", answer(raw)))?.title).toBe(
      "Example",
    );
    await expect(getSeries("1/../x", answer(raw))).rejects.toThrow();
  });
});
