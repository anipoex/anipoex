import { describe, expect, it } from "bun:test";
import {
  MediaFormat,
  MediaRelation,
  MediaType,
} from "@/graphql/types.generated";
import { type PrequelNode, prequelOf, toPrequel } from "./prequels";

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
  title: {
    __typename: "MediaTitle",
    userPreferred: `Romaji ${id}`,
    romaji: `Romaji ${id}`,
    english: null,
    native: `Native ${id}`,
  },
  synonyms: [`Alt ${id}`],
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
});

describe("toPrequel", () => {
  it("keeps its id, titles and chapters", () => {
    expect(toPrequel(node(2, 81))).toEqual({
      id: 2,
      titles: ["Romaji 2", "Native 2", "Alt 2"],
      chapters: 81,
    });
  });

  it("is none without a chapter total", () => {
    expect(toPrequel(node(2, null))).toBeUndefined();
  });
});
