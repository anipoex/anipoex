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
  chapterOffset,
  chapterOffsets$,
  offsetsVersion,
  prequels$,
  prequelTitles,
  setChapterOffset,
  setPrequels,
} = await import("./season-offsets");

const two = { id: 2, titles: ["Season Two", "Season Two Alt"], chapters: 40 };
const one = { id: 1, titles: ["Season One"], chapters: 81 };

describe("chapterOffset", () => {
  it("sums the prequels up to the one whose title the page carries", () => {
    setPrequels(1401, [two, one]);
    expect(chapterOffset(1401, "a", "season two")).toBe(40);
    expect(chapterOffset(1401, "a", "Season One (Official)")).toBe(121);
    expect(prequelTitles(1401)).toEqual([...two.titles, ...one.titles]);
  });

  it("is 0 on a page under the manga's own title", () => {
    setPrequels(1402, [two, one]);
    expect(chapterOffset(1402, "a", "Season Three")).toBe(0);
  });

  it("takes the one set by hand, 0 included, until it is cleared", () => {
    setPrequels(1404, [one]);
    setChapterOffset(1404, "a", 0);
    expect(chapterOffset(1404, "a", "Season One")).toBe(0);
    setChapterOffset(1404, "b", 12);
    expect(chapterOffset(1404, "b", "Season Three")).toBe(12);
    setChapterOffset(1404, "a", undefined);
    expect(chapterOffset(1404, "a", "Season One")).toBe(81);
    setChapterOffset(1404, "b", undefined);
    expect(chapterOffsets$["1404"].peek()).toBeUndefined();
  });

  it("clears only a source that has its own", () => {
    setChapterOffset(1409, "a", 5);
    setChapterOffset(1409, "b", undefined);
    expect(chapterOffsets$["1409"].peek()).toEqual({ a: 5 });
  });

  it("reads a record in an older shape as no prequels", () => {
    prequels$["1410"].set({ titles: ["T"], chapters: 81 } as never);
    expect(chapterOffset(1410, "a", "T")).toBe(0);
    expect(prequelTitles(1410)).toEqual([]);
  });
});

describe("setPrequels", () => {
  it("leaves an equal record alone and keeps none for no prequels", () => {
    setPrequels(1405, [one]);
    const kept = prequels$["1405"].peek();
    setPrequels(1405, [{ ...one, titles: [...one.titles] }]);
    expect(prequels$["1405"].peek()).toBe(kept);
    setPrequels(1405, []);
    expect(prequels$["1405"].peek()).toBeUndefined();
  });

  it("keeps a stored total that a chain stopped short of", () => {
    setPrequels(1406, [two, one]);
    // This device's detail of season one has no total yet.
    setPrequels(1406, [two], one.id);
    expect(prequels$["1406"].peek()).toHaveLength(2);
    // Another prequel there is a real change.
    setPrequels(1406, [two], 9);
    expect(prequels$["1406"].peek()).toHaveLength(1);
  });

  it("moves the manga's offsets version, and no other's", () => {
    const before = offsetsVersion(1407);
    const other = offsetsVersion(1408);
    setPrequels(1407, [one]);
    setChapterOffset(1407, "a", 3);
    expect(offsetsVersion(1407)).toBe(before + 2);
    expect(offsetsVersion(1408)).toBe(other);
  });
});
