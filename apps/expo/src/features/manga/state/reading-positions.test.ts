import { describe, expect, it, mock } from "bun:test";
import { mangaKey } from "../utils/manga-key";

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
  dropPosition,
  readingPositions$,
  restorePosition,
  savePosition,
  startAt,
} = await import("./reading-positions");
const { chaptersKey } = await import("./chapters");

const at = (chapterId: string, page = 3, offset = 0.25) => ({
  sourceId: "source-1",
  chapterId,
  number: Number(chapterId.slice(4)),
  scanlator: null,
  page,
  pages: 20,
  offset,
});

describe("reading positions", () => {
  it("keeps one record per manga", () => {
    savePosition("1", at("/ch-10"));
    savePosition("1", at("/ch-11"));
    expect(Object.keys(readingPositions$.peek())).toEqual(["1"]);
    expect(readingPositions$[1].chapterId.peek()).toBe("/ch-11");
  });

  it("skips an unchanged position", () => {
    savePosition("2", at("/ch-10"));
    const first = readingPositions$[2].peek();
    savePosition("2", at("/ch-10"));
    expect(readingPositions$[2].peek()).toBe(first);
  });

  it("drops only its chapter", () => {
    savePosition("3", at("/ch-10"));
    expect(dropPosition("3", "/ch-11")).toBeUndefined();
    expect(readingPositions$[3].peek()).toBeDefined();
    const dropped = dropPosition("3", "/ch-10");
    expect(dropped?.chapterId).toBe("/ch-10");
    expect("3" in readingPositions$.peek()).toBe(false);
  });

  it("puts a dropped position back", () => {
    savePosition("4", at("/ch-10", 7, 0.5));
    const dropped = dropPosition("4");
    if (!dropped) throw new Error("nothing dropped");
    restorePosition("4", dropped);
    expect(readingPositions$[4].peek()).toEqual(dropped);
  });

  it("opens a chapter at its saved page only on the same source", () => {
    savePosition("5", at("/ch-10", 7, 0.5));
    expect(startAt("5", "source-1", "/ch-10")).toEqual({
      page: 7,
      offset: 0.5,
    });
    expect(startAt("5", "source-2", "/ch-10")).toBeUndefined();
    expect(startAt("5", "source-1", "/ch-11")).toBeUndefined();
  });

  it("follows the saved position as it changes", () => {
    savePosition("6", at("/ch-10", 7, 0.5));
    savePosition("6", at("/ch-11", 2, 0));
    expect(startAt("6", "source-1", "/ch-10")).toBeUndefined();
    expect(startAt("6", "source-1", "/ch-11")).toEqual({ page: 2, offset: 0 });
  });

  it("opens at the top from page 1", () => {
    savePosition("7", at("/ch-10", 1, 0));
    expect(startAt("7", "source-1", "/ch-10")).toBeUndefined();
  });

  it("keeps the chapter at its top when nothing is saved", () => {
    // A chapter finished off the list drops its record; the next opens here.
    savePosition("8", at("/ch-11", 1, 0));
    expect(readingPositions$[8].chapterId.peek()).toBe("/ch-11");
    expect(startAt("8", "source-1", "/ch-11")).toBeUndefined();
  });

  it("moves to another chapter at its top", () => {
    savePosition("10", at("/ch-10", 7, 0.5));
    savePosition("10", at("/ch-11", 1, 0));
    expect(readingPositions$[10].chapterId.peek()).toBe("/ch-11");
  });

  it("keeps a saved page when an earlier chapter is left at its top", () => {
    savePosition("11", at("/ch-3", 6, 0.2));
    savePosition("11", at("/ch-1", 1, 0));
    expect(startAt("11", "source-1", "/ch-3")).toEqual({
      page: 6,
      offset: 0.2,
    });
  });

  it("keeps a saved page when an unnumbered chapter is left at its top", () => {
    const unnumbered = { ...at("/ch-x", 1, 0), number: -1 };
    savePosition("13", { ...at("/ch-y", 6, 0.2), number: -2 });
    savePosition("13", unnumbered);
    savePosition("14", at("/ch-3", 6, 0.2));
    savePosition("14", unnumbered);
    expect(readingPositions$[13].chapterId.peek()).toBe("/ch-y");
    expect(readingPositions$[14].chapterId.peek()).toBe("/ch-3");
  });

  it("moves a top record to an earlier chapter's top", () => {
    savePosition("12", at("/ch-3", 1, 0));
    savePosition("12", at("/ch-1", 1, 0));
    expect(readingPositions$[12].chapterId.peek()).toBe("/ch-1");
  });

  it("keeps a saved place when the top is saved over it", () => {
    savePosition("9", at("/ch-10", 7, 0.5));
    savePosition("9", at("/ch-10", 1, 0));
    expect(startAt("9", "source-1", "/ch-10")).toEqual({
      page: 7,
      offset: 0.5,
    });
  });
});

describe("keys from before manga keys", () => {
  it("reads a position stored under the bare AniList id", () => {
    const stored = { ...at("/ch-4", 5, 0.5), readAt: 1 };
    // As the persisted table held it, keyed by the id as a string.
    readingPositions$.assign({ "7123": stored });
    const key = mangaKey("anilist", 7123);
    expect(key).toBe("7123");
    expect(startAt(key, "source-1", "/ch-4")).toEqual({ page: 5, offset: 0.5 });
    expect(dropPosition(key)).toEqual(stored);
  });

  it("keeps the chapter lists' storage key", () => {
    expect(chaptersKey(mangaKey("anilist", 7123), "source-1")).toBe(
      "7123/source-1",
    );
  });
});
