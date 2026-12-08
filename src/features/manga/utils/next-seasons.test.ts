import { describe, expect, it } from "bun:test";
import {
  MediaFormat,
  MediaRelation,
  MediaStatus,
  MediaType,
} from "@/graphql/types.generated";
import { nextSeasons } from "./next-seasons";
import type { PrequelNode } from "./prequels";

const node = (
  id: number,
  status: MediaStatus,
  chapters: number | null,
  year: number,
  extra: Partial<PrequelNode> = {},
): PrequelNode => ({
  __typename: "Media",
  id,
  type: MediaType.Manga,
  format: MediaFormat.Manga,
  status,
  chapters,
  coverImage: null,
  title: null,
  synonyms: null,
  startDate: { __typename: "FuzzyDate", year, month: 1, day: 1 },
  endDate: null,
  ...extra,
});

const sequels = (...nodes: PrequelNode[]) => ({
  relations: {
    __typename: "MediaConnection" as const,
    edges: nodes.map((n) => ({
      __typename: "MediaEdge" as const,
      relationType: MediaRelation.Sequel,
      node: n,
    })),
  },
});

const START = Date.UTC(2020, 0, 1);
const none = () => undefined;

describe("nextSeasons", () => {
  it("counts a releasing sequel's chapters past the end", () => {
    const { seasons } = nextSeasons(
      sequels(node(2, MediaStatus.Releasing, null, 2025)),
      START,
      81,
      102,
      none,
    );
    expect(seasons.map(({ node, ...s }) => [node.id, s])).toEqual([
      [2, { from: 82, to: 102, count: 21 }],
    ]);
  });

  it("keeps the sequel with nothing past the end, counting none", () => {
    const { seasons } = nextSeasons(
      sequels(node(2, MediaStatus.Releasing, null, 2025)),
      START,
      81,
      81,
      none,
    );
    expect(seasons[0].count).toBe(0);
  });

  it("skips a novel and a spin-off that started earlier", () => {
    const { seasons } = nextSeasons(
      sequels(
        node(3, MediaStatus.Finished, 10, 2025, { format: MediaFormat.Novel }),
        node(4, MediaStatus.Finished, 10, 2018),
        node(2, MediaStatus.Releasing, null, 2025),
      ),
      START,
      81,
      90,
      none,
    );
    expect(seasons.map((s) => s.node.id)).toEqual([2]);
  });

  it("follows a finished sequel the page passes, through known relations", () => {
    const second = node(2, MediaStatus.Finished, 40, 2024);
    const third = node(3, MediaStatus.Releasing, null, 2026);
    const relations = { 2: sequels(third) } as Record<
      number,
      ReturnType<typeof sequels>
    >;
    const { seasons, missing } = nextSeasons(
      sequels(second),
      START,
      81,
      140,
      (id) => relations[id],
    );
    expect(missing).toBeUndefined();
    expect(seasons.map(({ node, ...s }) => [node.id, s])).toEqual([
      [2, { from: 82, to: 121, count: 40 }],
      [3, { from: 122, to: 140, count: 19 }],
    ]);
  });

  it("names the sequel whose relations it lacks, and stops short of it", () => {
    const { seasons, missing } = nextSeasons(
      sequels(node(2, MediaStatus.Finished, 40, 2024)),
      START,
      81,
      140,
      none,
    );
    expect(seasons.map((s) => s.node.id)).toEqual([2]);
    expect(missing).toBe(2);
  });

  it("doesn't look past a finished sequel the page doesn't pass", () => {
    const { missing } = nextSeasons(
      sequels(node(2, MediaStatus.Finished, 40, 2024)),
      START,
      81,
      100,
      none,
    );
    expect(missing).toBeUndefined();
  });
});
