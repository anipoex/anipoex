import { describe, expect, test } from "bun:test";
import type { HomeSectionsQuery } from "../graphql/home-sections.generated";
import { sectionActivities, sectionGenres, sectionMedia } from "./section-data";

const media = (id: number) => ({ __typename: "Media" as const, id }) as never;

const data = {
  trending: { __typename: "Page", media: [media(1), null, media(2)] },
  planning: {
    __typename: "Page",
    mediaList: [
      { id: 9, media: media(3) },
      { id: 10, media: null },
    ],
  },
  following: {
    __typename: "Page",
    activities: [
      { __typename: "ListActivity", id: 7, user: { id: 1 } },
      { __typename: "ListActivity", id: 8, user: { id: 42 } },
      { __typename: "TextActivity" },
      null,
    ],
  },
  genres: ["Action", null, "Hentai", "Drama"],
} as unknown as HomeSectionsQuery;

const ids = (list: { id: number }[]) => list.map((m) => m.id);

describe("sectionMedia", () => {
  test("a Page section skips missing media", () => {
    expect(ids(sectionMedia(data, "trending"))).toEqual([1, 2]);
  });

  test("Planning takes its list entries' media", () => {
    expect(ids(sectionMedia(data, "planning"))).toEqual([3]);
  });

  test("a section not loaded is empty", () => {
    expect(sectionMedia(data, "top")).toEqual([]);
    expect(sectionMedia(undefined, "trending")).toEqual([]);
  });
});

describe("sectionActivities", () => {
  test("keeps list activities only", () => {
    expect(sectionActivities(data, "following").map((a) => a.id)).toEqual([
      7, 8,
    ]);
  });

  test("leaves out the viewer's own", () => {
    expect(sectionActivities(data, "following", 42).map((a) => a.id)).toEqual([
      7,
    ]);
  });
});

describe("sectionGenres", () => {
  test("skips missing and adult genres", () => {
    expect(sectionGenres(data)).toEqual(["Action", "Drama"]);
  });
});
