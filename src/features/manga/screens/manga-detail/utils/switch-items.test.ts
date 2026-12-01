import { describe, expect, it } from "bun:test";
import { switchItems } from "./switch-items";

const probe = (latest: number, matched = true) => ({
  provider: "x",
  providerName: "x",
  latest,
  count: matched ? 1 : 0,
  matched,
  errored: false,
  updatedAt: 1,
});

const sources = ["a", "b", "c", "d"].map((id) => ({
  id,
  name: `Source ${id.toUpperCase()}`,
}));

describe("switchItems", () => {
  it("lists the other matched sources, the one ahead first", () => {
    const probes = {
      a: probe(140),
      b: probe(140.5),
      c: probe(145),
      d: probe(150, false),
    };
    expect(switchItems(sources, "a", 140, 138, {}, probes)).toEqual({
      more: false,
      items: [
        { id: "c", name: "Source C", latest: 145, unread: 7, ahead: true },
        { id: "b", name: "Source B", latest: 140.5, unread: 2, ahead: false },
      ],
    });
  });

  it("counts a source only up to its first gap past the progress", () => {
    const probes = {
      a: probe(126),
      b: { ...probe(133), gaps: [132, 131, 127] },
    };
    expect(switchItems(sources, "a", 126, 124, {}, probes).items).toEqual([
      { id: "b", name: "Source B", latest: 133, unread: 2, ahead: false },
    ]);
  });

  it("marks none ahead with nothing past the reading progress", () => {
    const probes = { a: probe(141), b: probe(143) };
    expect(switchItems(sources, "a", 141, 143, {}, probes).items[0].ahead).toBe(
      false,
    );
  });

  it("marks none ahead when the selected source's latest is unknown", () => {
    const probes = { a: probe(140), b: probe(145) };
    expect(
      switchItems(sources, "a", undefined, 140, {}, probes).items[0].ahead,
    ).toBe(false);
  });

  it("lists five, and says when more didn't fit", () => {
    const many = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({
      id,
      name: id,
    }));
    const probes = Object.fromEntries(
      many.map(({ id }, i) => [id, probe(100 + i)]),
    );
    const six = switchItems(many.slice(0, 6), "a", 100, 100, {}, probes);
    expect(six).toMatchObject({ more: false });
    expect(six.items).toHaveLength(5);
    const seven = switchItems(many, "a", 100, 100, {}, probes);
    expect(seven.more).toBe(true);
    expect(seven.items.map(({ id }) => id)).toEqual(["g", "f", "e", "d", "c"]);
  });
});
