import { describe, expect, it } from "bun:test";
import {
  bestLatest,
  bestSource,
  chaptersAhead,
  nextAutoPick,
  otherSources,
} from "./best-source";
import type { PickPrefs } from "./compare-sources";

const NONE: PickPrefs = { read: 0, challenged: {}, languages: [] };

const src = (id: string) => ({ id, name: id });
const probe = (latest: number, matched = true, errored = false) => ({
  provider: "x",
  providerName: "x",
  latest,
  count: matched ? 1 : 0,
  matched,
  errored,
  updatedAt: 1,
});

describe("bestSource", () => {
  it("picks the matched source furthest ahead, ties by name", () => {
    const sources = ["c", "b", "a"].map(src);
    expect(
      bestSource(
        sources,
        {},
        { a: probe(40), b: probe(42), c: probe(42) },
        NONE,
      ),
    ).toBe("b");
  });

  it("skips excluded, unmatched, failing and suspicious sources", () => {
    const sources = ["a", "b", "c", "d", "e", "f"].map(src);
    const probes = {
      a: probe(500),
      b: probe(0, false),
      c: probe(0, false, true),
      d: probe(41),
      e: probe(40),
      f: probe(42),
    };
    expect(
      bestSource(
        sources,
        { f: { reason: "other", updatedAt: 1 } },
        probes,
        NONE,
      ),
    ).toBe("d");
  });

  it("picks nothing when no source matched", () => {
    expect(
      bestSource([src("a")], {}, { a: probe(0, false) }, NONE),
    ).toBeUndefined();
  });

  it("takes an unchallenged source over a challenged one on a tie", () => {
    const sources = ["a", "b"].map(src);
    expect(
      bestSource(
        sources,
        {},
        { a: probe(42), b: probe(42) },
        { read: 0, challenged: { a: 1 }, languages: [] },
      ),
    ).toBe("b");
  });
});

describe("nextAutoPick", () => {
  const probes = { a: probe(141), b: probe(140) };

  it("picks when nothing is chosen", () => {
    expect(nextAutoPick(undefined, "a", true, probes, 0)).toBe("a");
  });

  it("replaces an automatic pick with a better one", () => {
    expect(
      nextAutoPick({ sourceId: "b", auto: true }, "a", true, probes, 0),
    ).toBe("a");
  });

  it("replaces a pick made by hand with a source further ahead", () => {
    expect(nextAutoPick({ sourceId: "b" }, "a", true, probes, 0)).toBe("a");
  });

  it("keeps a pick made by hand that a gapped source only seems to pass", () => {
    const gapped = { a: { ...probe(128), gaps: [127] }, b: probe(126) };
    expect(
      nextAutoPick({ sourceId: "b" }, "a", true, gapped, 124),
    ).toBeUndefined();
  });

  it("keeps a pick made by hand on a tie, or when its read failed", () => {
    const tie = { a: probe(140.5), b: probe(140) };
    expect(nextAutoPick({ sourceId: "b" }, "a", true, tie, 0)).toBeUndefined();
    const failed = { a: probe(141), b: probe(140, true, true) };
    expect(
      nextAutoPick({ sourceId: "b" }, "a", true, failed, 0),
    ).toBeUndefined();
  });

  it("does nothing when the best is already picked", () => {
    expect(
      nextAutoPick({ sourceId: "a", auto: true }, "a", true, probes, 0),
    ).toBeUndefined();
  });

  it("does nothing when auto-pick is off, or nothing qualifies", () => {
    expect(nextAutoPick(undefined, "a", false, probes, 0)).toBeUndefined();
    expect(
      nextAutoPick({ sourceId: "b" }, "a", false, probes, 0),
    ).toBeUndefined();
    expect(nextAutoPick(undefined, undefined, true, probes, 0)).toBeUndefined();
  });
});

describe("bestLatest", () => {
  it("takes the newest readable source, past suspicious and excluded ones", () => {
    const probes = {
      a: probe(500),
      b: probe(0, false),
      c: probe(41),
      d: probe(40),
      e: probe(45),
    };
    const excluded = { e: { reason: "other" as const, updatedAt: 1 } };
    expect(bestLatest(excluded, probes)).toBe(41);
  });

  it("is undefined with nothing readable", () => {
    expect(bestLatest({}, { a: probe(0, false) })).toBeUndefined();
  });
});

describe("chaptersAhead", () => {
  const sources = ["a", "b", "c", "d"].map(src);

  it("counts whole chapters past the selected source", () => {
    const probes = { a: probe(140), b: probe(145), c: probe(141) };
    expect(chaptersAhead(sources, "a", 140, 0, {}, probes)).toBe(5);
  });

  it("counts the other source only up to its first gap", () => {
    const probes = {
      a: probe(126),
      b: { ...probe(133), gaps: [132, 131, 130, 129] },
    };
    expect(chaptersAhead(sources, "a", 126, 124, {}, probes)).toBe(2);
  });

  it("is 0 under one whole chapter, or with the selected one ahead", () => {
    expect(
      chaptersAhead(
        sources,
        "a",
        140,
        0,
        {},
        { a: probe(140), b: probe(140.5) },
      ),
    ).toBe(0);
    expect(
      chaptersAhead(sources, "a", 145, 0, {}, { a: probe(145), b: probe(140) }),
    ).toBe(0);
  });

  it("counts only chapters past the reading progress too", () => {
    const probes = { a: probe(141), b: probe(143), c: probe(145) };
    expect(chaptersAhead(sources, "a", 141, 143, {}, probes)).toBe(2);
    expect(chaptersAhead(sources, "a", 141, 145, {}, probes)).toBe(0);
  });

  it("skips excluded, unmatched and failing sources", () => {
    const probes = {
      a: probe(140),
      b: probe(150),
      c: probe(0, false, true),
      d: probe(160, false),
    };
    const excluded = { b: { reason: "outdated" as const, updatedAt: 1 } };
    expect(chaptersAhead(sources, "a", 140, 0, excluded, probes)).toBe(0);
  });
});

describe("otherSources", () => {
  it("lists the other readable sources, newest first", () => {
    const sources = ["a", "b", "c", "d"].map(src);
    const probes = {
      a: probe(140),
      b: probe(139),
      c: probe(145),
      d: probe(0, false),
    };
    expect(
      otherSources(sources, "a", 0, {}, probes).map(({ id }) => id),
    ).toEqual(["c", "b"]);
  });
});
