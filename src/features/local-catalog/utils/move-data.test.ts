import { describe, expect, it } from "bun:test";
import type { QueuedDownload } from "@/features/downloads/state/download-queue";
import {
  followMoves,
  movedPath,
  movedQueue,
  movedRecord,
  movesOf,
} from "./move-data";

describe("movedRecord", () => {
  it("takes the old record when the new key has none", () => {
    expect(movedRecord({ a: 1 }, undefined, true)).toEqual({ a: 1 });
    expect(movedRecord("pick", undefined, false)).toBe("pick");
  });

  it("keeps what the new key has, per source when nested", () => {
    expect(movedRecord({ a: 1, b: 2 }, { b: 9 }, true)).toEqual({ a: 1, b: 9 });
    expect(movedRecord("old", "new", false)).toBe("new");
  });
});

const queued = (manga: QueuedDownload["manga"], key: string) =>
  ({
    key,
    order: 0,
    state: "queued",
    manga,
    source: { id: "s1", name: "Source A" },
    chapter: { url: "/c1", name: "1", number: 1, scanlator: null, memo: null },
  }) as QueuedDownload;

describe("movedQueue", () => {
  const ex = (key: string) => ({ id: 7, key: key as "local:7", title: "Ex" });
  it("rekeys the manga's entries and leaves other manga alone", () => {
    const queue = {
      "local:7/s1/aa": queued(ex("local:7"), "local:7/s1/aa"),
      "5/s1/cc": queued({ id: 5, title: "Other" }, "5/s1/cc"),
    };
    expect(movedQueue(queue, {}, "local:7", "123")).toEqual([
      [
        "local:7/s1/aa",
        {
          ...queue["local:7/s1/aa"],
          key: "123/s1/aa",
          manga: { id: 123, key: "123", title: "Ex" },
        },
      ],
    ]);
  });

  it("only drops an entry the new key has queued or downloaded", () => {
    const queue = {
      "local:7/s1/aa": queued(ex("local:7"), "local:7/s1/aa"),
      "local:7/s1/bb": queued(ex("local:7"), "local:7/s1/bb"),
      "123/s1/aa": queued(ex("123"), "123/s1/aa"),
    };
    const downloaded = { "123/s1": { bb: "local" } };
    expect(movedQueue(queue, downloaded, "local:7", "123")).toEqual([
      ["local:7/s1/aa", undefined],
      ["local:7/s1/bb", undefined],
    ]);
  });
});

describe("movedPath", () => {
  it("renames the manga folder's id and leaves other manga alone", () => {
    const path = "downloads/Ex [local_7]/Source A [s1]/1 [aa].cbz";
    expect(movedPath(path, "local:7", "mangaupdates:9")).toBe(
      "downloads/Ex [mangaupdates_9]/Source A [s1]/1 [aa].cbz",
    );
    expect(movedPath(path, "local:8", "123")).toBeUndefined();
  });
});

describe("movesOf", () => {
  it("lists rows and tracker keys that moved, nothing else", () => {
    const catalog = {
      updatedAt: 0,
      anime: [],
      manga: [
        { id: 7, updatedAt: 1, deletedAt: 1, movedTo: "mangaupdates:9" },
        { id: 8, updatedAt: 1, deletedAt: 1 },
        { id: 9, title: { userPreferred: "Live" } },
      ],
    };
    const progress = {
      version: 1,
      updatedAt: 0,
      anime: {},
      manga: {
        "mangaupdates:9": { updatedAt: 2, deletedAt: 2, movedTo: "123" },
        "mangaupdates:4": { updatedAt: 2, status: "CURRENT" },
      },
    };
    expect(movesOf(catalog, progress)).toEqual([
      { from: "local:7", to: "mangaupdates:9" },
      { from: "mangaupdates:9", to: "123" },
    ]);
  });
});

describe("followMoves", () => {
  const moves = [
    { from: "local:7", to: "mangaupdates:9" },
    { from: "mangaupdates:9", to: "123" },
    { from: "local:1", to: "local:2" },
    { from: "local:2", to: "local:1" },
  ] as const;

  it("ends at the last key of a chain", () => {
    expect(followMoves("local:7", moves)).toBe("123");
    expect(followMoves("mangaupdates:9", moves)).toBe("123");
  });

  it("leaves a key that never moved, and stops on a loop", () => {
    expect(followMoves("local:8", moves)).toBe("local:8");
    expect(followMoves("local:1", moves)).toBe("local:1");
    expect(followMoves("local:2", moves)).toBe("local:2");
  });
});
