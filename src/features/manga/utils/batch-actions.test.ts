import { describe, expect, mock, test } from "bun:test";
import type { DownloadMenuArgs } from "@/features/downloads/utils/download-menu";
import { MediaListStatus } from "@/graphql/types.generated";
import type { Chapter } from "./to-chapters";
import type { MangaEntry } from "./to-entries";

// The download queue persists: the same stub as the other tests.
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
  batchOutcome,
  batchTally,
  downloadSummary,
  planDeletes,
  planDownloads,
  queuedMembership,
  withList,
  editAll,
  localOutcome,
} = await import("./batch-actions");

const ch = (number: number) =>
  ({
    id: `https://example.com/c/${number}`,
    number,
    title: `Chapter ${number}`,
    date: "",
    scanlator: null,
    memo: "",
  }) as Chapter;

const entry = (id: number) => ({ id }) as MangaEntry;
const args = (id: number, chapters: Chapter[], progress: number) =>
  ({
    manga: { id, title: `Manga ${id}` },
    source: { id: "source-1", name: "Source A" },
    chapters,
    progress,
    downloadedHashes: new Set<string>(),
  }) as DownloadMenuArgs;

describe("planDownloads", () => {
  // 1 has read 1 of 3, 2 has no source, 3 has a source but no list stored.
  const argsOf = ({ id }: MangaEntry) =>
    id === 1
      ? args(1, [ch(3), ch(2), ch(1)], 1)
      : id === 3
        ? args(3, [], 0)
        : undefined;
  const entries = [entry(1), entry(2), entry(3)];

  test("queues each manga's pick and counts the ones it skips", () => {
    const plan = planDownloads(entries, "unread", argsOf);
    expect(plan.items.map((i) => i.chapter.number)).toEqual([2, 3]);
    expect(plan.items[0].manga.id).toBe(1);
    expect(plan.noSource).toBe(1);
    expect(plan.noList).toBe(1);
  });

  test("next takes one chapter per manga", () => {
    const plan = planDownloads(entries, "next", argsOf);
    expect(plan.items.map((i) => i.chapter.number)).toEqual([2]);
  });

  test("the toast says what was queued, then what was skipped", () => {
    const plan = planDownloads(entries, "unread", argsOf);
    expect(downloadSummary(2, plan)).toBe(
      "Downloading 2 chapters · 1 manga without a source · 1 manga to open first",
    );
    expect(downloadSummary(0, { items: [], noSource: 0, noList: 0 })).toBe(
      "Nothing to download",
    );
  });
});

describe("planDeletes", () => {
  test("takes every source's downloads of the picked manga only", () => {
    const plan = planDeletes([1, 2], {
      "1/source-1": { a: 1, b: 1 },
      "1/source-2": { c: 1 },
      "2/source-1": {},
      "12/source-1": { d: 1 },
    });
    expect(plan.groups).toEqual([
      { mangaId: 1, sourceId: "source-1", hashes: ["a", "b"] },
      { mangaId: 1, sourceId: "source-2", hashes: ["c"] },
    ]);
    expect(plan.chapters).toBe(3);
    expect(plan.manga).toBe(1);
  });
});

describe("withList", () => {
  test("adds or removes, and says when nothing changes", () => {
    expect(withList(["A"], "B", true)).toEqual(["A", "B"]);
    expect(withList(["A", "B"], "A", false)).toEqual(["B"]);
    expect(withList(["A"], "A", true)).toBeUndefined();
    expect(withList([], "A", false)).toBeUndefined();
  });
});

describe("batch outcome", () => {
  const saved = { done: "Saved", one: "change" };

  test("tallies sent, failed and waiting entries", () => {
    expect(batchTally([1, 2, 3, 4], { 2: { error: "Bad" }, 3: {} })).toEqual({
      sent: 2,
      failed: 1,
      left: 1,
    });
  });

  test("all sent is a success", () => {
    expect(batchOutcome({ sent: 12, failed: 0, left: 0 }, saved, true)).toEqual(
      { label: "Saved 12 changes", variant: "success" },
    );
  });

  test("offline from the start keeps them on the device", () => {
    expect(batchOutcome({ sent: 0, failed: 0, left: 1 }, saved, false)).toEqual(
      {
        label: "1 change kept on this device · it goes out when you're online",
        variant: "info",
      },
    );
  });

  test("some waiting say when they go out", () => {
    expect(
      batchOutcome({ sent: 4, failed: 0, left: 8 }, saved, false).label,
    ).toBe("Saved 4 of 12 · 8 go out when you're back online");
    expect(batchOutcome({ sent: 4, failed: 0, left: 1 }, saved, true)).toEqual({
      label: "Saved 4 of 5 · 1 goes out in a minute or so",
      variant: "warning",
    });
  });

  test("a refused one makes it an error", () => {
    expect(
      batchOutcome(
        { sent: 10, failed: 2, left: 0 },
        { done: "Removed", one: "manga", many: "manga" },
        true,
      ),
    ).toEqual({
      label: "Removed 10 of 12 · 2 couldn't be removed",
      variant: "error",
    });
  });
});

describe("queuedMembership", () => {
  const known = { status: MediaListStatus.Planning, lists: ["A"] };

  test("a queued change wins over what AniList has", () => {
    expect(
      queuedMembership(known, {
        at: 1,
        edits: { status: MediaListStatus.Current, customLists: ["A", "B"] },
      }),
    ).toEqual({ status: MediaListStatus.Current, lists: ["A", "B"] });
  });

  test("a second batch builds on the first one's lists", () => {
    const first = withList(queuedMembership(known, undefined).lists, "B", true);
    const pending = { at: 1, edits: { customLists: first } };
    expect(withList(queuedMembership(known, pending).lists, "C", true)).toEqual(
      ["A", "B", "C"],
    );
  });

  test("a queued removal leaves it in no list", () => {
    expect(queuedMembership(known, { at: 1, remove: true })).toEqual({
      status: undefined,
      lists: [],
    });
  });

  test("AniList's when nothing is queued", () => {
    expect(queuedMembership(known, undefined)).toEqual(known);
    expect(queuedMembership(undefined, undefined)).toEqual({
      status: undefined,
      lists: [],
    });
  });
});

describe("local batch", () => {
  test("counts changed and failed saves, going on past a failure", async () => {
    const result = await editAll([1, 2, 3, 4], async (n) => {
      if (n === 2) throw new Error("not loaded");
      return n !== 3;
    });
    expect(result).toEqual({ changed: 2, failed: 1 });
  });

  test("says what failed and what a local-only batch saved", () => {
    const words = { done: "Saved", one: "change" };
    expect(localOutcome({ changed: 2, failed: 1 }, words)).toEqual({
      failure: "Couldn't save 1 manga on this device",
      saved: "Saved 2 changes",
    });
    expect(localOutcome({ changed: 0, failed: 0 }, words)).toEqual({
      failure: undefined,
      saved: undefined,
    });
  });
});
