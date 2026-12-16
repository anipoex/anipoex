import { beforeEach, describe, expect, it, mock } from "bun:test";
import { mockExtensions } from "@/features/extensions/utils/extensions.mock";
import { memoryStorage } from "../utils/chapter-storage/chapter-storage.mock";

const pending: Record<string, (mangas: unknown[]) => void> = {};
const search = mock(
  (sourceId: string, query: string, _page: number) =>
    new Promise<{ mangas: unknown[]; hasNextPage: boolean }>(
      (resolve, reject) => {
        if (query === "boom") return reject(new Error("down"));
        pending[`${sourceId}:${query}`] = (mangas) =>
          resolve({ mangas, hasNextPage: false });
      },
    ),
);
const toastError = mock((_label: string) => {});

mock.module("@/features/extensions", () =>
  mockExtensions({ runtime: { search } }),
);
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(() => {}, { error: toastError }),
}));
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

mock.module("../utils/chapter-storage", () => memoryStorage);
// A source picked before keeps the page stored with its chapters.
memoryStorage.entries["9/a"] = {
  manga: { url: "/9", title: "Stored" },
  chapters: [],
};

const {
  deselectSource,
  isDeselected,
  matching$,
  resumeSource,
  selectSource,
  source$,
} = await import("./source");
const { setManual } = await import("./manual-matches");

const A = { id: "a", name: "Alpha" };
const B = { id: "b", name: "Beta" };
const hit = { url: "/1", title: "One Piece", thumbnailUrl: null };
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  search.mockClear();
  toastError.mockClear();
  source$.set({});
});

describe("selectSource", () => {
  it("stores the exact match and skips the repeated english query", async () => {
    const done = selectSource("1", A, {
      search: ["One Piece", "One Piece"],
      all: ["One Piece"],
    });
    await flush();
    expect(matching$[1].get()).toBe(true);
    pending["a:One Piece"]([hit]);
    await done;
    expect(search).toHaveBeenCalledTimes(1);
    expect(source$[1].get()).toEqual({
      sourceId: "a",
      manga: { url: "/1", title: "One Piece" },
    });
    expect(matching$[1].get()).toBe(false);
  });

  it("reuses the page stored with the source's chapters instead of searching", async () => {
    await selectSource("9", A, { search: ["p"], all: ["p"] });
    expect(search).not.toHaveBeenCalled();
    expect(source$[9].get()).toEqual({
      sourceId: "a",
      manga: { url: "/9", title: "Stored" },
    });
    expect(matching$[9].get()).toBe(false);
  });

  it("uses the manual page without searching", async () => {
    setManual("1003", "a", { url: "/m", title: "Mine", thumbnailUrl: null });
    await selectSource("1003", A, { search: ["p"], all: ["p"] });
    expect(search).not.toHaveBeenCalled();
    expect(source$[1003].get()).toEqual({
      sourceId: "a",
      manga: { url: "/m", title: "Mine" },
    });
  });

  it("prefers the manual page over the stored chapters' page", async () => {
    memoryStorage.entries["1004/a"] = {
      manga: { url: "/stored", title: "Stored" },
      chapters: [],
    };
    setManual("1004", "a", { url: "/m", title: "Mine", thumbnailUrl: null });
    await selectSource("1004", A, { search: ["p"], all: ["p"] });
    expect(source$[1004].get()).toEqual({
      sourceId: "a",
      manga: { url: "/m", title: "Mine" },
    });
  });

  it("stores the pick before the search resolves", async () => {
    const done = selectSource("5", A, { search: ["p"], all: ["p"] });
    expect(source$[5].get()).toEqual({ sourceId: "a" });
    await flush();
    pending["a:p"]([]);
    await done;
    expect(source$[5].get()).toEqual({ sourceId: "a", manga: null });
  });

  it("stores null when nothing matches", async () => {
    const done = selectSource("2", A, { search: ["x", null], all: ["x"] });
    await flush();
    pending["a:x"]([{ ...hit, title: "x party" }]);
    // Null tells the caller the source was searched and has no match.
    expect(await done).toBeNull();
    expect(source$[2].get()).toEqual({ sourceId: "a", manga: null });
  });

  it("lets the last pick win", async () => {
    const first = selectSource("3", A, { search: ["t"], all: ["t"] });
    const second = selectSource("3", B, { search: ["t"], all: ["t"] });
    await flush();
    pending["b:t"]([{ ...hit, title: "t" }]);
    await second;
    pending["a:t"]([]);
    await first;
    expect(source$[3].get()).toEqual({
      sourceId: "b",
      manga: { url: "/1", title: "t" },
    });
  });

  it("toasts and keeps the pick without a manga when the search fails", async () => {
    source$[4].set({ sourceId: "b", manga: null });
    expect(
      await selectSource("4", A, { search: ["boom"], all: ["boom"] }),
    ).toHaveProperty("error");
    expect(toastError).toHaveBeenCalledWith("Couldn't search Alpha");
    expect(source$[4].get()).toEqual({ sourceId: "a" });
    expect(matching$[4].get()).toBe(false);
  });
});

describe("deselectSource", () => {
  it("clears only the chosen source", () => {
    source$[6].set({ sourceId: "a", manga: null });
    deselectSource("6", "b");
    expect(source$[6].get()).toEqual({ sourceId: "a", manga: null });
    deselectSource("6", "a");
    expect(source$[6].get()).toBeUndefined();
  });

  it("marks a deselect by hand so opening the detail picks none", () => {
    source$[8].set({ sourceId: "a", manga: null });
    deselectSource("8", "a", true);
    expect(source$[8].get()).toEqual({ deselected: true });
    expect(isDeselected(source$[8].get())).toBe(true);
  });

  it("drops the search still running for it", async () => {
    const done = selectSource("7", A, { search: ["d"], all: ["d"] });
    deselectSource("7", "a");
    expect(matching$[7].get()).toBe(false);
    await flush();
    pending["a:d"]([{ ...hit, title: "d" }]);
    expect(await done).toBeUndefined();
    expect(source$[7].get()).toBeUndefined();
  });
});

describe("search timeout", () => {
  it("ends a hung search like a failed one so a retry can run", async () => {
    await selectSource("10", A, { search: ["hang"], all: ["hang"] }, 10);
    expect(toastError).toHaveBeenCalledWith("Couldn't search Alpha");
    expect(source$[10].get()).toEqual({ sourceId: "a" });
    expect(matching$[10].get()).toBe(false);
    const retry = resumeSource("10", A, { search: ["ok"], all: ["ok"] });
    expect(retry).toBeDefined();
    await flush();
    pending["a:ok"]([{ ...hit, title: "ok" }]);
    await retry;
    expect(source$[10].get()).toEqual({
      sourceId: "a",
      manga: { url: "/1", title: "ok" },
    });
  });
});

describe("resumeSource", () => {
  const titles = { search: ["r"], all: ["r"] };

  it("searches a pick that has no manga yet", async () => {
    source$[6].set({ sourceId: "a" });
    const done = resumeSource("6", A, titles);
    await flush();
    pending["a:r"]([{ ...hit, title: "r" }]);
    await done;
    expect(source$[6].get()).toEqual({
      sourceId: "a",
      manga: { url: "/1", title: "r" },
    });
  });

  it("keeps a scan's pick marked as automatic", async () => {
    source$[11].set({ sourceId: "a", auto: true });
    const done = resumeSource("11", A, titles);
    await flush();
    pending["a:r"]([{ ...hit, title: "r" }]);
    await done;
    expect(source$[11].get()).toEqual({
      sourceId: "a",
      manga: { url: "/1", title: "r" },
      auto: true,
    });
  });

  it("leaves a finished match, another source's pick and a running search alone", async () => {
    search.mockClear();
    source$[7].set({ sourceId: "a", manga: null });
    source$[8].set({ sourceId: "b" });
    source$[9].set({ sourceId: "a" });
    matching$[9].set(true);
    await resumeSource("7", A, titles);
    await resumeSource("8", A, titles);
    await resumeSource("9", A, titles);
    expect(search).not.toHaveBeenCalled();
    matching$[9].set(false);
  });
});
