import { describe, expect, it, mock } from "bun:test";
import { internal } from "@legendapp/state";
import { memoryStorage } from "../utils/chapter-storage/chapter-storage.mock";

mock.module("../utils/chapter-storage", () => memoryStorage);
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

const { chapters$, readChapters, setChapters } = await import("./chapters");
const { exclusions$ } = await import("./exclusions");

// Manga ids from 100 up: chapters in memory are shared with other state tests.
const page = { manga: { url: "/1", title: "One" }, chapters: [] };
memoryStorage.entries["101/a"] = page;
memoryStorage.entries["104/a"] = page;
memoryStorage.entries["105/a"] = page;
memoryStorage.failing.add("103/a");
const { writes } = memoryStorage;
const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("chapters$", () => {
  it("reads one manga's entry in one source once storage answers", async () => {
    expect(await readChapters("101", "a")).toEqual(page);
    expect(await readChapters("101", "b")).toBeUndefined();
  });

  it("reads nothing when storage fails", async () => {
    expect(await readChapters("103", "a")).toBeUndefined();
  });

  it("writes only the entry that changed", async () => {
    const value = { manga: { url: "/2", title: "Two" }, chapters: [] };
    await readChapters("102", "b");
    writes.length = 0;
    setChapters("102", "b", value);
    await flush();
    expect(writes).toEqual([["102/b", value]]);
    expect(await readChapters("102", "b")).toEqual(value);
  });

  it("writes an entry it never read", async () => {
    const value = { manga: { url: "/6", title: "Six" }, chapters: [] };
    writes.length = 0;
    setChapters("106", "a", value);
    await flush();
    expect(writes).toEqual([["106/a", value]]);
    expect(await readChapters("106", "a")).toEqual(value);
  });

  it("drops the entry of a source when it becomes excluded", async () => {
    await readChapters("104", "a");
    writes.length = 0;
    exclusions$["104"].set({ a: { reason: "other", updatedAt: 1 } });
    await flush();
    expect(writes).toEqual([["104/a", undefined]]);
    expect(await readChapters("104", "a")).toBeUndefined();

    // An exclusion already in place doesn't drop the list again.
    writes.length = 0;
    exclusions$["104"].set({
      a: { reason: "other", updatedAt: 1 },
      b: { reason: "other", updatedAt: 2, deletedAt: 2 },
    });
    await flush();
    expect(writes).toEqual([]);
  });

  it("drops an entry it never read", async () => {
    writes.length = 0;
    exclusions$["105"].set({ a: { reason: "other", updatedAt: 1 } });
    await flush();
    expect(writes).toEqual([["105/a", undefined]]);
  });

  it("keeps no node per field of an entry, read or set", async () => {
    const nodes = (key: string) => internal.getNode(chapters$[key]).children;
    await readChapters("101", "a");
    chapters$["101/a"].get();
    expect(nodes("101/a")).toBeUndefined();
    setChapters("107", "a", {
      manga: { url: "/7", title: "Seven" },
      chapters: [],
    });
    chapters$["107/a"].get();
    expect(nodes("107/a")).toBeUndefined();
  });

  it("leaves an entry alone when it's set to an equal list", async () => {
    const value = { manga: { url: "/8", title: "Eight" }, chapters: [] };
    setChapters("108", "a", value);
    await flush();
    let changes = 0;
    chapters$["108/a"].onChange(() => changes++);
    writes.length = 0;
    setChapters("108", "a", structuredClone(value));
    await flush();
    expect(changes).toBe(0);
    expect(writes).toEqual([]);
  });
});
