import { describe, expect, it } from "bun:test";
import {
  MediaFormat,
  MediaRelation,
  MediaType,
} from "@/graphql/types.generated";
import {
  dayOf,
  hasSequel,
  type PrequelNode,
  prequelOf,
  toPrequel,
} from "./prequels";

const node = (
  id: number,
  chapters: number | null,
  extra: Partial<PrequelNode> = {},
): PrequelNode => ({
  __typename: "Media",
  id,
  type: MediaType.Manga,
  format: MediaFormat.Manga,
  chapters,
  status: null,
  coverImage: null,
  title: {
    __typename: "MediaTitle",
    userPreferred: `Romaji ${id}`,
    romaji: `Romaji ${id}`,
    english: null,
    native: `Native ${id}`,
  },
  synonyms: [`Alt ${id}`],
  startDate: null,
  endDate: null,
  ...extra,
});

const edge = (relationType: MediaRelation, n: PrequelNode) => ({
  __typename: "MediaEdge" as const,
  relationType,
  node: n,
});

const media = (...edges: ReturnType<typeof edge>[]) => ({
  relations: { __typename: "MediaConnection" as const, edges },
});

describe("prequelOf", () => {
  it("takes the prequel in print, not a sequel, an anime or a novel", () => {
    const comic = node(3, 81);
    expect(
      prequelOf(
        media(
          edge(MediaRelation.Sequel, node(1, 10)),
          edge(MediaRelation.Prequel, node(2, 5, { type: MediaType.Anime })),
          edge(
            MediaRelation.Prequel,
            node(4, 9, { format: MediaFormat.Novel }),
          ),
          edge(MediaRelation.Prequel, comic),
        ),
      ),
    ).toBe(comic);
    expect(prequelOf(media(edge(MediaRelation.Sequel, node(1, 10))))).toBe(
      undefined,
    );
  });

  it("skips a one-shot and a spin-off that started after the manga", () => {
    const date = (year: number) => ({
      __typename: "FuzzyDate" as const,
      year,
      month: null,
      day: null,
    });
    const comic = node(3, 81, { startDate: date(2018) });
    const start = dayOf(date(2020));
    expect(
      prequelOf(
        media(
          edge(
            MediaRelation.Prequel,
            node(1, 1, { format: MediaFormat.OneShot }),
          ),
          edge(MediaRelation.Prequel, node(2, 47, { startDate: date(2021) })),
          edge(MediaRelation.Prequel, comic),
        ),
        start,
      ),
    ).toBe(comic);
  });
});

describe("hasSequel", () => {
  it("counts only a sequel in print", () => {
    expect(hasSequel(media(edge(MediaRelation.Sequel, node(2, null))))).toBe(
      true,
    );
    const novel = node(3, null, { format: MediaFormat.Novel });
    const anime = node(4, null, { type: MediaType.Anime });
    expect(
      hasSequel(
        media(
          edge(MediaRelation.Sequel, novel),
          edge(MediaRelation.Sequel, anime),
          edge(MediaRelation.Prequel, node(5, 81)),
        ),
      ),
    ).toBe(false);
    expect(hasSequel(null)).toBe(false);
  });
});

describe("toPrequel", () => {
  it("keeps its id, titles, chapters, start and end", () => {
    expect(toPrequel(node(2, 81))).toEqual({
      id: 2,
      titles: ["Romaji 2", "Native 2", "Alt 2"],
      chapters: 81,
    });
    const startDate = {
      __typename: "FuzzyDate" as const,
      year: 2022,
      month: 3,
      day: null,
    };
    expect(toPrequel(node(2, 81, { startDate }))?.start).toBe(
      Date.UTC(2022, 2, 1),
    );
    const endDate = { ...startDate, year: 2024, day: 9 };
    expect(toPrequel(node(2, 81, { endDate }))?.end).toBe(Date.UTC(2024, 2, 9));
  });

  it("is none without a chapter total", () => {
    expect(toPrequel(node(2, null))).toBeUndefined();
  });
});
