import { describe, expect, it } from "bun:test";
import { MediaListStatus, MediaStatus } from "@/graphql/types.generated";
import type { NextSeason } from "./next-seasons";
import type { PrequelNode } from "./prequels";
import { hiddenRow, hiddenSequels, seasonCard } from "./season-card";

const season = (
  id: number,
  status: MediaStatus,
  from: number,
  to: number,
  count: number,
): NextSeason => ({
  node: {
    id,
    status,
    title: { userPreferred: `Season ${id}` },
  } as PrequelNode,
  from,
  to,
  count,
});

const none = () => undefined;
const shown = () => false;

describe("seasonCard", () => {
  it("offers a sequel the sources carry", () => {
    const card = seasonCard(
      [season(2, MediaStatus.Releasing, 82, 102, 21)],
      none,
      shown,
    );
    expect(card?.heading).toBe("Next season");
    expect(card?.rows[0].line).toBe("21 chapters past ch. 81");
    expect(card?.rows[0].label).toBe(
      "Season 2, not on your list, Releasing, 21 chapters after chapter 81",
    );
    expect(card?.target?.id).toBe(2);
  });

  it("links a listed sequel with its status and progress, nothing to add", () => {
    const card = seasonCard(
      [season(2, MediaStatus.Releasing, 82, 102, 21)],
      () => ({ status: MediaListStatus.Current, progress: 5 }),
      shown,
    );
    expect(card?.rows[0].line).toBe("Reading · c.5");
    expect(card?.rows[0].label).toBe("Season 2, Reading, chapter 5");
    expect(card?.target).toBeUndefined();
  });

  it("shows only the status of a listed sequel not started", () => {
    const card = seasonCard(
      [season(2, MediaStatus.Releasing, 82, 102, 21)],
      () => ({ status: MediaListStatus.Planning, progress: 0 }),
      shown,
    );
    expect(card?.rows[0].line).toBe("Planning");
    expect(card?.rows[0].label).toBe("Season 2, Planning");
  });

  it("is a quiet link while no source reaches the sequel", () => {
    const card = seasonCard(
      [season(2, MediaStatus.Releasing, 82, 81, 0)],
      none,
      shown,
    );
    expect(card?.heading).toBe("Sequel on AniList");
    expect(card?.rows[0].line).toBe("Not on your sources yet");
    expect(card?.target).toBeUndefined();
  });

  it("gives each season a row, Add only on the one missing", () => {
    const card = seasonCard(
      [
        season(2, MediaStatus.Finished, 82, 121, 40),
        season(3, MediaStatus.Releasing, 122, 140, 19),
      ],
      (id) =>
        id === 2
          ? { status: MediaListStatus.Completed, progress: 40 }
          : undefined,
      shown,
    );
    expect(card?.heading).toBe("Continues in 2 entries");
    expect(card?.rows.map((row) => row.line)).toEqual([
      "Completed · ch. 82–121",
      "19 chapters past ch. 121",
    ]);
    expect(card?.target?.id).toBe(3);
  });

  it("drops a hidden sequel, and with it the card", () => {
    expect(
      seasonCard(
        [season(2, MediaStatus.Releasing, 82, 102, 21)],
        none,
        () => true,
      ),
    ).toBeUndefined();
  });
});

describe("hiddenSequels", () => {
  const chain = [
    season(2, MediaStatus.Finished, 82, 102, 21),
    season(3, MediaStatus.Releasing, 103, 114, 12),
  ];

  it("lists the hidden ones the card leaves out", () => {
    expect(hiddenSequels(chain, none, (id) => id === 3)).toEqual([
      { id: 3, title: "Season 3" },
    ]);
  });

  it("is empty when nothing is hidden", () => {
    expect(hiddenSequels(chain, none, shown)).toEqual([]);
  });

  it("takes every season when all are hidden, and the card has none", () => {
    const all = () => true;
    expect(seasonCard(chain, none, all)).toBeUndefined();
    expect(hiddenSequels(chain, none, all).map((s) => s.id)).toEqual([2, 3]);
  });

  it("skips a hidden sequel on the list, which the card still shows", () => {
    const listed = (id: number) =>
      id === 2 ? { status: MediaListStatus.Planning, progress: 0 } : undefined;
    expect(hiddenSequels(chain, listed, () => true)).toEqual([
      { id: 3, title: "Season 3" },
    ]);
  });
});

describe("hiddenRow", () => {
  it("names one sequel", () => {
    expect(hiddenRow(["A"])).toEqual({
      text: "A",
      titles: undefined,
      spoken: "Hidden: A",
      label: "Show A",
      shown: "A is back in Next season",
    });
  });

  it("counts two and lists them", () => {
    expect(hiddenRow(["A", "B"])).toEqual({
      text: "2 sequels",
      titles: "A\u00a0· B",
      spoken: "Hidden: 2 sequels: A and B",
      label: "Show A and B",
      shown: "A and B are back in Next season",
    });
  });

  it("joins three or more with commas and a last and", () => {
    const row = hiddenRow(["A", "B", "C"]);
    expect(row.text).toBe("3 sequels");
    expect(row.titles).toBe("A\u00a0· B\u00a0· C");
    expect(row.label).toBe("Show A, B and C");
  });
});
