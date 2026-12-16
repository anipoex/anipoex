import { describe, expect, it, mock } from "bun:test";

mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable() {
      return {};
    }
    set() {}
    deleteTable() {}
    getMetadata() {
      return {};
    }
    setMetadata() {}
    deleteMetadata() {}
  },
}));

const {
  autoOffset,
  chapterOffset,
  chapterOffsets$,
  hasPrequels,
  offsetEditable,
  offsetsVersion,
  prequels$,
  prequelTitles,
  seasonEnd,
  setChapterOffset,
  setPrequels,
} = await import("./season-offsets");

const two = { id: 2, titles: ["Season Two", "Season Two Alt"], chapters: 40 };
const one = { id: 1, titles: ["Season One"], chapters: 81 };

/** A page listing chapters `from` to `to`. */
const page = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    url: `/c/${from + i}`,
    name: `Chapter ${from + i}`,
    number: from + i,
    dateUpload: 0,
    scanlator: null,
    memo: null,
  }));

const DAY = 86_400_000;
const daysAgo = (days: number) => Date.now() - days * DAY;

describe("autoOffset", () => {
  it("weighs a page against a finished season's total, whatever its title", () => {
    setPrequels("1411", { chapters: 21, prequels: [one] });
    expect(autoOffset("1411", "Another Name", page(1, 102))).toEqual({
      offset: 81,
      reason: "continues",
      prequel: "Season One",
    });
    expect(autoOffset("1411", "Another Name", page(1, 21)).offset).toBe(0);
  });

  it("takes an offset only by a clear margin over 0", () => {
    setPrequels("1412", {
      chapters: 203,
      prequels: [{ ...one, chapters: 72 }],
    });
    expect(autoOffset("1412", "T", page(1, 203))).toMatchObject({
      offset: 0,
      reason: "restarts",
    });
    // A finished season's total is exact: 72 + 203 holds both.
    expect(autoOffset("1412", "T", page(1, 275))).toMatchObject({
      offset: 72,
      reason: "continues",
    });
    // A running season's guess asks half again: 100 by the prequel's pace,
    // which 160 − 72 beats by less than that.
    setPrequels("1426", {
      start: daysAgo(365),
      prequels: [
        { ...one, chapters: 72, start: daysAgo(628), end: daysAgo(365) },
      ],
    });
    expect(autoOffset("1426", "T", page(1, 160)).offset).toBe(0);
    setPrequels("1427", {
      chapters: 100,
      prequels: [{ ...one, chapters: 72 }],
    });
    expect(autoOffset("1427", "T", page(1, 160)).offset).toBe(72);
  });

  it("leaves a page that fits no guess to the title, as with no count", () => {
    // About 1 chapter expected: neither 0 nor 81 leaves 1–30 near it.
    setPrequels("1425", {
      start: daysAgo(12),
      prequels: [{ ...one, start: daysAgo(1640), end: daysAgo(20) }],
    });
    expect(autoOffset("1425", "Season One", page(1, 30))).toMatchObject({
      offset: 81,
      reason: "title",
    });
    expect(autoOffset("1425", "Another Name", page(1, 30))).toMatchObject({
      offset: 0,
      reason: "unsure",
    });
    // About 60 expected: a page short of it may be a source behind.
    setPrequels("1429", {
      start: daysAgo(1200),
      prequels: [{ ...one, start: daysAgo(4000), end: daysAgo(2400) }],
    });
    expect(autoOffset("1429", "Season One", page(1, 15))).toMatchObject({
      offset: 0,
      reason: "unsure",
    });
  });

  it("restarts a finished sequel listed from a late chapter", () => {
    setPrequels("1421", { chapters: 200, prequels: [one] });
    expect(autoOffset("1421", "T", page(150, 200)).offset).toBe(0);
  });

  it("expects a running season's chapters at its prequel's own pace", () => {
    // 201 chapters in 4 years: 100 in the 2 years since this one started.
    setPrequels("1413", {
      start: daysAgo(730),
      prequels: [
        { ...one, chapters: 201, start: daysAgo(2190), end: daysAgo(730) },
      ],
    });
    expect(autoOffset("1413", "T", page(0, 72)).offset).toBe(0);
    expect(autoOffset("1413", "T", page(1, 281)).offset).toBe(201);
    // Started days ago: a page past the prequel's total holds both seasons.
    setPrequels("1414", {
      start: daysAgo(12),
      prequels: [{ ...one, start: daysAgo(1640), end: daysAgo(20) }],
    });
    expect(autoOffset("1414", "Another Name", page(1, 102)).offset).toBe(81);
  });

  it("leaves the gap between seasons out of the pace", () => {
    // 81 chapters in 4 years, then 6 years off: 6 years in, about 121.
    setPrequels("1422", {
      start: daysAgo(2190),
      prequels: [{ ...one, start: daysAgo(5840), end: daysAgo(4380) }],
    });
    expect(autoOffset("1422", "T", page(1, 150)).offset).toBe(0);
  });

  it("takes a page that ends at a prequel's total for that prequel's", () => {
    setPrequels("1419", {
      chapters: 203,
      prequels: [{ ...one, chapters: 72 }],
    });
    expect(autoOffset("1419", "Another Name", page(1, 71))).toMatchObject({
      offset: 72,
      reason: "prequel",
    });
    // Started days ago at the prequel's pace: 81 chapters can't be this one's.
    setPrequels("1420", {
      start: daysAgo(12),
      prequels: [{ ...one, start: daysAgo(1640), end: daysAgo(20) }],
    });
    expect(autoOffset("1420", "Another Name", page(1, 81))).toMatchObject({
      offset: 81,
      reason: "prequel",
    });
    expect(autoOffset("1420", "Another Name", page(1, 2)).offset).toBe(0);
  });

  it("keeps a short page of a finished sequel, far from the prequel's total", () => {
    setPrequels("1423", { chapters: 150, prequels: [one] });
    expect(autoOffset("1423", "Another Name", page(1, 30))).toMatchObject({
      offset: 0,
      reason: "restarts",
    });
  });

  it("never lets a prequel's title outweigh AniList's count", () => {
    setPrequels("1416", { chapters: 21, prequels: [one] });
    expect(autoOffset("1416", "Season One", page(1, 102))).toMatchObject({
      offset: 81,
      reason: "continues",
    });
    setPrequels("1418", { chapters: 121, prequels: [one] });
    expect(autoOffset("1418", "Season One", page(1, 121))).toMatchObject({
      offset: 0,
      reason: "restarts",
    });
  });

  it("takes the prequel's title when the count can't tell its page from this one", () => {
    // 85 against 81: 1–81 fits both, so only the title says whose it is.
    setPrequels("1428", { chapters: 85, prequels: [one] });
    expect(autoOffset("1428", "Season One", page(1, 81))).toMatchObject({
      offset: 81,
      reason: "prequel",
    });
    expect(autoOffset("1428", "Another Name", page(1, 81))).toMatchObject({
      offset: 0,
      reason: "restarts",
    });
    // 78 against 81: 1–78 ends at this season's exact total, title or not.
    setPrequels("1430", { chapters: 78, prequels: [one] });
    expect(autoOffset("1430", "Season One", page(1, 78))).toMatchObject({
      offset: 0,
      reason: "restarts",
    });
  });

  it("counts on from a page that starts past a total when AniList can't tell", () => {
    setPrequels("1415", { prequels: [two, one] });
    expect(autoOffset("1415", "T", page(82, 102))).toMatchObject({
      offset: 40,
      reason: "after",
    });
    expect(autoOffset("1415", "T", page(122, 130)).offset).toBe(121);
    // A prequel with no end date gives no pace.
    setPrequels("1424", {
      start: daysAgo(12),
      prequels: [{ ...one, start: daysAgo(1640) }],
    });
    expect(autoOffset("1424", "T", page(1, 102)).reason).toBe("unsure");
  });

  it("follows a prequel's title only when AniList can't tell", () => {
    setPrequels("1417", { prequels: [two, one] });
    expect(autoOffset("1417", "season two", page(1, 60)).offset).toBe(40);
    expect(autoOffset("1417", "Season One (Official)", page(1, 150))).toEqual({
      offset: 121,
      reason: "title",
      prequel: "Season One",
    });
    expect(autoOffset("1417", "Season Two", page(1, 30))).toMatchObject({
      offset: 40,
      reason: "title",
    });
    expect(autoOffset("1417", "Season Three", page(1, 150))).toMatchObject({
      offset: 0,
      reason: "unsure",
    });
    expect(prequelTitles("1417")).toEqual([...two.titles, ...one.titles]);
  });
});

describe("chapterOffset", () => {
  it("takes the one set by hand, 0 included, until it is cleared", () => {
    setPrequels("1404", { prequels: [one] });
    const prequel = page(1, 81);
    setChapterOffset("1404", "a", 0);
    expect(chapterOffset("1404", "a", "Season One", prequel)).toBe(0);
    setChapterOffset("1404", "b", 12);
    expect(chapterOffset("1404", "b", "Season Three", prequel)).toBe(12);
    setChapterOffset("1404", "a", undefined);
    expect(chapterOffset("1404", "a", "Season One", prequel)).toBe(81);
    setChapterOffset("1404", "b", undefined);
    expect(chapterOffsets$["1404"].peek()).toBeUndefined();
  });

  it("can be changed with a prequel or with one of its own", () => {
    expect(offsetEditable("1431", "a")).toBe(false);
    setChapterOffset("1431", "a", 4);
    expect(offsetEditable("1431", "a")).toBe(true);
    expect(offsetEditable("1431", "b")).toBe(false);
    setPrequels("1431", { prequels: [one] });
    expect(offsetEditable("1431", "b")).toBe(true);
  });

  it("clears only a source that has its own", () => {
    setChapterOffset("1409", "a", 5);
    setChapterOffset("1409", "b", undefined);
    expect(chapterOffsets$["1409"].peek()).toEqual({ a: 5 });
  });

  it("reads the first build's record as the season's prequels", () => {
    prequels$["1410"].set([one] as never);
    expect(chapterOffset("1410", "a", "Season One", page(1, 81))).toBe(81);
    expect(prequelTitles("1410")).toEqual(one.titles);
  });
});

describe("setPrequels", () => {
  it("leaves an equal record alone and keeps none for no prequels", () => {
    setPrequels("1405", { prequels: [one] });
    const kept = prequels$["1405"].peek();
    setPrequels("1405", { prequels: [{ ...one, titles: [...one.titles] }] });
    expect(prequels$["1405"].peek()).toBe(kept);
    setPrequels("1405", { prequels: [] });
    expect(prequels$["1405"].peek()).toBeUndefined();
  });

  it("ends a finished manga at its total only with a sequel", () => {
    const sequel = { start: 1, chapters: 81, sequel: true as const };
    setPrequels("1431", { ...sequel, prequels: [] });
    expect(seasonEnd("1431")).toBe(81);
    expect(hasPrequels("1431")).toBe(false);
    const kept = prequels$["1431"].peek();
    setPrequels("1431", { ...sequel, prequels: [] });
    expect(prequels$["1431"].peek()).toBe(kept);
    // No sequel: chapters past the total are this manga's, so nothing is kept.
    setPrequels("1432", { start: 1, chapters: 81, prequels: [] });
    expect(prequels$["1432"].peek()).toBeUndefined();
    setPrequels("1433", { start: 1, chapters: 81, prequels: [one] });
    expect(seasonEnd("1433")).toBeUndefined();
    expect(hasPrequels("1433")).toBe(true);
    // Back to running on AniList: the detail drops the end.
    setPrequels("1431", { start: 1, prequels: [] });
    expect(seasonEnd("1431")).toBeUndefined();
  });

  it("keeps a stored total that a chain stopped short of", () => {
    setPrequels("1406", { prequels: [two, one] });
    // This device's detail of season one has no total yet.
    setPrequels("1406", { prequels: [two] }, one.id);
    expect(prequels$["1406"].peek()?.prequels).toHaveLength(2);
    // Another prequel there is a real change.
    setPrequels("1406", { prequels: [two] }, 9);
    expect(prequels$["1406"].peek()?.prequels).toHaveLength(1);
  });

  it("moves the manga's offsets version, and no other's", () => {
    const before = offsetsVersion("1407");
    const other = offsetsVersion("1408");
    setPrequels("1407", { prequels: [one] });
    setChapterOffset("1407", "a", 3);
    expect(offsetsVersion("1407")).toBe(before + 2);
    expect(offsetsVersion("1408")).toBe(other);
  });
});
