import { beforeEach, describe, expect, it, jest, mock } from "bun:test";
import { mockExtensions } from "@/features/extensions/utils/extensions.mock";
import { memoryStorage } from "../utils/chapter-storage/chapter-storage.mock";
import { parseMangaKey } from "../utils/manga-key";

const searchCalls: string[] = [];
const searchPending: Record<string, (titles: string[]) => void> = {};
const chaptersPending: Record<
  string,
  { resolve: (c: unknown) => void; reject: (e: Error) => void }
> = {};
const chaptersCalls: string[] = [];

const search = mock((sourceId: string, query: string, _page: number) => {
  searchCalls.push(sourceId);
  return new Promise<{ mangas: unknown[]; hasNextPage: boolean }>((resolve) => {
    searchPending[sourceId] = (titles) =>
      resolve({
        mangas: titles.map((title) => ({
          url: `/${sourceId}`,
          title,
          thumbnailUrl: `/${sourceId}.jpg`,
        })),
        hasNextPage: false,
      });
    void query;
  });
});
const chapters = mock((sourceId: string, url: string, _title: string) => {
  chaptersCalls.push(`${sourceId}${url}`);
  return new Promise<unknown>((resolve, reject) => {
    chaptersPending[sourceId] = { resolve, reject };
  });
});

let hostsReply = async (): Promise<string[]> => [];
mock.module("@/features/extensions", () =>
  mockExtensions({
    runtime: { search, chapters, challengedHosts: () => hostsReply() },
  }),
);
const shown = mock(
  (_label: string, _options?: { action?: { onAction: () => void } }) => {},
);
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(shown, { error() {} }),
}));
const activity = {
  progress: mock((_done: number) => {}),
  end: mock((_found: number) => {}),
  mark: mock((_id: string, _mark: unknown) => {}),
};
const startScanActivity = mock((_args: unknown) => activity);
mock.module("../utils/scan-activity", () => ({
  startScanActivity,
  startLibraryActivity: () => ({
    manga: () => () => activity,
    finishing() {},
    end() {},
  }),
}));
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

const { exclusions$, pins$, decideByHand } = await import("./exclusions");
const { source$ } = await import("./source");
const {
  probes$,
  scanning$,
  scanningAll$,
  scanProgress$,
  autoPick,
  renumberProbes,
  scanSources,
  probeSource,
  rejectPrequelPage,
  turns,
  isScanning,
  stopScan,
  stopScanAll,
} = await import("./probes");
const { activeScans$ } = await import("./active-scans");
const { seenReach$ } = await import("./seen-reach");
const { fetchChapters } = await import("../utils/fetch-chapters");
const { PARALLEL_BATCH, RECENT_SCAN_MS } = await import("../utils/msu");
const { clearManual, readManual, setManual } = await import("./manual-matches");
const { titleSearch$ } = await import("./title-search");
const { dropChapters, readChapters } = await import("./chapters");
const { forgetByTitle, takeByTitle } = await import("./title-takes");
const { settings$ } = await import("@/state/settings");
const { countedProbes, setChapterOffset, setPrequels } = await import(
  "./season-offsets"
);

const DAY = 86_400_000;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
/** Waits up to ~100ms: a loaded run reaches a search later than a fixed sleep. */
const until = async (done: () => boolean) => {
  for (let i = 0; i < 50 && !done(); i++) await Bun.sleep(2);
};
const sources = (...ids: string[]) =>
  ids.map((id) => ({ id, name: id.toUpperCase(), initials: "XX" }));
const titles = { search: ["T"], all: ["T"] };
const ch = (name: string, number: number) => ({
  url: `/c/${name}`,
  name,
  number,
  dateUpload: 0,
  scanlator: null,
  memo: null,
});
// A source's whole run from chapter 1: a lone chapter would leave gaps.
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const scan = (over: Record<string, unknown> = {}) =>
  scanSources({
    key: "201",
    sources: sources("a"),
    titles,
    read: () => 0,
    keep: undefined,
    ...over,
  } as Parameters<typeof scanSources>[0]);
/** Answers a source's search with a hit and chapters with the given numbers. */
async function answer(id: string, numbers: number[]) {
  await flush();
  searchPending[id](["T"]);
  await flush();
  chaptersPending[id].resolve({
    chapters: numbers.map((n) => ch(`c${n}`, n)),
  });
}

beforeEach(() => {
  startScanActivity.mockClear();
  activity.progress.mockClear();
  activity.end.mockClear();
  activity.mark.mockClear();
  shown.mockClear();
  search.mockClear();
  chapters.mockClear();
  searchCalls.length = 0;
  chaptersCalls.length = 0;
  probes$.set({});
  seenReach$.set({});
  scanning$.set({});
  scanningAll$.set({});
  scanProgress$.set({});
  exclusions$.set({});
  pins$.set({});
  source$.set({});
  // Earlier tests leave reads that never answer, holding their source's turn.
  turns.clear();
  // A stored page skips the search, and most tests answer one.
  for (const key of Object.keys(memoryStorage.entries)) {
    const [raw, sourceId] = key.split("/");
    const manga = parseMangaKey(raw);
    if (manga) dropChapters(manga, sourceId);
  }
});

describe("probeSource", () => {
  it("a matched source becomes a probe with its latest chapter", async () => {
    const done = probeSource("201", { id: "a", name: "A" }, titles);
    await flush();
    searchPending.a(["T"]);
    await flush();
    chaptersPending.a.resolve({
      chapters: [ch("Ch.12", 12), ch("Chapter 13", -1)],
    });
    expect(await done).toMatchObject({
      matched: true,
      count: 2,
      latest: 13,
      errored: false,
    });
    await flush();
    // Stored, so picking the source later neither searches nor loads.
    expect(memoryStorage.entries["201/a"]).toEqual({
      manga: { url: "/a", title: "T", thumbnailUrl: "/a.jpg" },
      chapters: [ch("Ch.12", 12), ch("Chapter 13", -1)],
    });
  });

  it("reads the manual page instead of searching", async () => {
    setManual("1005", "m", { url: "/mine", title: "Mine", thumbnailUrl: null });
    const done = probeSource("1005", { id: "m", name: "M" }, titles);
    await flush();
    expect(searchCalls).not.toContain("m");
    expect(chaptersCalls).toContain("m/mine");
    chaptersPending.m.resolve({ chapters: [ch("Ch.3", 3)] });
    expect(await done).toMatchObject({ matched: true, latest: 3 });
  });

  it("no equal title is a no-match probe", async () => {
    const done = probeSource("201", { id: "a", name: "A" }, titles);
    await flush();
    searchPending.a(["Other"]);
    expect(await done).toMatchObject({
      matched: false,
      count: 0,
      latest: 0,
      errored: false,
    });
    expect(chapters).not.toHaveBeenCalled();
  });

  it("a thrown chapters read is an error probe", async () => {
    const done = probeSource("201", { id: "a", name: "A" }, titles);
    await flush();
    searchPending.a(["T"]);
    await flush();
    chaptersPending.a.reject(new Error("down"));
    expect(await done).toMatchObject({ errored: true, matched: false });
  });

  it("a chapter read that never answers ends as an error probe", async () => {
    const done = probeSource("201", { id: "h", name: "H" }, titles, 20, 20);
    await flush();
    // its own source id, so the hung read never meets another test's load
    searchPending.h(["T"]);
    expect(await done).toMatchObject({ errored: true, matched: false });
  });

  it("reads a stored page without searching, and searches when it fails", async () => {
    memoryStorage.entries["1006/s"] = {
      manga: { url: "/old", title: "T" },
      chapters: [],
    };
    const done = probeSource("1006", { id: "s", name: "S" }, titles);
    await flush();
    await flush();
    expect(searchCalls).not.toContain("s");
    chaptersPending.s.resolve({ chapters: [ch("c4", 4)] });
    expect(await done).toMatchObject({ matched: true, latest: 4 });

    const again = probeSource("1006", { id: "s", name: "S" }, titles);
    await flush();
    await flush();
    chaptersPending.s.reject(new Error("gone"));
    await flush();
    searchPending.s(["T"]);
    await flush();
    expect(chaptersCalls.at(-1)).toBe("s/s");
    chaptersPending.s.resolve({ chapters: [ch("c5", 5)] });
    expect(await again).toMatchObject({ matched: true, latest: 5 });
    await flush();
    expect(memoryStorage.entries["1006/s"].manga.url).toBe("/s");
  });

  it("a stored page that hangs is an error, not searched again", async () => {
    memoryStorage.entries["1007/t"] = {
      manga: { url: "/t", title: "T" },
      chapters: [],
    };
    const done = probeSource("1007", { id: "t", name: "T" }, titles, 20, 20);
    expect(await done).toMatchObject({ errored: true });
    expect(searchCalls).not.toContain("t");
  });

  it("a stored page the runtime times out is an error, not searched again", async () => {
    memoryStorage.entries["1009/r"] = {
      manga: { url: "/r", title: "T" },
      chapters: [],
    };
    const done = probeSource("1009", { id: "r", name: "R" }, titles);
    await flush();
    await flush();
    chaptersPending.r.reject(new Error("java.io.IOException: timeout"));
    expect(await done).toMatchObject({ errored: true });
    expect(searchCalls).not.toContain("r");
  });

  it("an empty stored page found again by the search is read once", async () => {
    memoryStorage.entries["1008/e"] = {
      manga: { url: "/e", title: "T" },
      chapters: [],
    };
    const done = probeSource("1008", { id: "e", name: "E" }, titles);
    await flush();
    await flush();
    chaptersPending.e.resolve({ chapters: [] });
    await flush();
    searchPending.e(["T"]);
    await done;
    expect(chaptersCalls.filter((c) => c === "e/e")).toHaveLength(1);
  });

  it("a probe shares the detail's chapter load", async () => {
    const detail = fetchChapters("a", { url: "/a", title: "T" });
    const done = probeSource("201", { id: "a", name: "A" }, titles);
    await flush();
    searchPending.a(["T"]);
    await flush();
    chaptersPending.a.resolve({ chapters: [ch("c5", 5)] });
    await detail;
    expect(await done).toMatchObject({ latest: 5, count: 1 });
    expect(chapters).toHaveBeenCalledTimes(1);
  });
});

describe("scanSources", () => {
  it("probes land one by one", async () => {
    const done = scan({ sources: sources("a", "b") });
    await answer("a", [3]);
    await flush();
    expect(probes$["201"].a.get()?.latest).toBe(3);
    expect(scanning$["201"].a.get()).toBeUndefined();
    expect(scanning$["201"].b.get()).toBe(true);
    searchPending.b([]);
    await done;
    expect(scanning$["201"].get()).toEqual({});
  });

  it("a stopped source frees its row and keeps its last probe", async () => {
    probes$["201"].b.set({ latest: 7 } as never);
    const done = scan({ sources: sources("a", "b") });
    await flush();
    stopScan("201", "b");
    expect(scanning$["201"].b.get()).toBeUndefined();
    await answer("a", [3]);
    await done;
    expect(probes$["201"].b.get()?.latest).toBe(7);
    expect(probes$["201"].a.get()?.latest).toBe(3);
    expect(activity.progress).toHaveBeenLastCalledWith(2);
    // The stopped call answering late changes nothing.
    searchPending.b([]);
    await flush();
    expect(probes$["201"].b.get()?.latest).toBe(7);
  });

  it("shows a running scan in activeScans$ and a stopped source as stopped", async () => {
    const done = scan({ sources: sources("a", "b") });
    await flush();
    expect(activeScans$["201"].marks.b.state.get()).toBe("scanning");
    stopScan("201", "b");
    expect(activeScans$["201"].marks.b.state.get()).toBe("stopped");
    await answer("a", [3]);
    await done;
    expect(activeScans$["201"].get()).toBeUndefined();
  });

  it("a slow source holds one slot, not the next sources", async () => {
    const ids = Array.from({ length: PARALLEL_BATCH + 1 }, (_, i) => `s${i}`);
    const done = scan({ sources: sources(...ids) });
    await flush();
    expect(searchCalls).not.toContain(ids[PARALLEL_BATCH]);
    // s0 never answers; s1 answering frees its slot for the 11th.
    searchPending.s1([]);
    // Past the stored-page read (storage answers after 1ms) to its search.
    await until(() => searchCalls.includes(ids[PARALLEL_BATCH]));
    expect(searchCalls).toContain(ids[PARALLEL_BATCH]);
    for (const id of ids.slice(2)) searchPending[id]([]);
    searchPending.s0([]);
    await done;
  });

  it("two manga read one source in turn", async () => {
    const first = scan({ key: "301", sources: sources("q") });
    const second = scan({ key: "302", sources: sources("q") });
    await Bun.sleep(5);
    expect(searchCalls).toEqual(["q"]);
    searchPending.q([]);
    await until(() => searchCalls.length === 2);
    expect(searchCalls).toEqual(["q", "q"]);
    searchPending.q([]);
    await Promise.all([first, second]);
  });

  it("a read past slow.after is stopped and skipped from then on", async () => {
    probes$["201"].z.set({ latest: 7 } as never);
    const skipped = new Map<string, string>();
    const slow = { after: 20, skipped };
    const first = scan({ sources: sources("z", "y"), slow });
    await flush();
    searchPending.y([]);
    await first;
    expect([...skipped]).toEqual([["z", "Z"]]);
    expect(probes$["201"].z.get()?.latest).toBe(7);
    expect(scanning$["201"].z.get()).toBeUndefined();
    searchCalls.length = 0;
    const second = scan({ key: "202", sources: sources("z", "y"), slow });
    await until(() => searchCalls.length > 0);
    expect(searchCalls).toEqual(["y"]);
    searchPending.y([]);
    await second;
  });

  it("reports a source that runs past the limit as missed", async () => {
    const missed: string[] = [];
    const slow = {
      after: 20,
      skipped: new Map<string, string>(),
      missed: (id: string) => missed.push(id),
    };
    const done = scan({ key: "203", sources: sources("v", "u"), slow });
    await flush();
    searchPending.u([]);
    await done;
    expect(missed).toEqual(["v"]);
  });

  it("reports a source already skipped as missed for the next manga", async () => {
    const missed: string[] = [];
    const slow = {
      after: 1000,
      skipped: new Map([["source-1", "Source A"]]),
      missed: (id: string) => missed.push(id),
    };
    const done = scan({
      key: "204",
      sources: sources("source-1", "t"),
      slow,
    });
    await flush();
    searchPending.t([]);
    await done;
    expect(missed).toEqual(["source-1"]);
  });

  it("a stopped read's slow timer leaves a newer rescan alone", async () => {
    const slow = { after: 20, skipped: new Map<string, string>() };
    const first = scan({ sources: sources("s"), slow });
    await flush();
    stopScan("201", "s");
    await first;
    const rescan = scan({ sources: sources("s"), only: ["s"] });
    await Bun.sleep(40);
    searchPending.s([]);
    await until(() => searchCalls.filter((id) => id === "s").length === 2);
    expect(searchCalls.filter((id) => id === "s")).toHaveLength(2);
    searchPending.s([]);
    await rescan;
    expect(probes$["201"].s.get()?.matched).toBe(false);
  });

  it("a slow timer that fires after a suspension gives the read a new window", async () => {
    // Long enough that a loaded run arms the timer before the jump.
    const slow = { after: 200, skipped: new Map<string, string>() };
    const now = Date.now;
    let suspended = 0;
    Date.now = () => now() + suspended;
    try {
      const first = scan({ sources: sources("w"), slow });
      await flush();
      suspended = 60_000;
      await Bun.sleep(250);
      expect(slow.skipped.size).toBe(0);
      await Bun.sleep(250);
      expect([...slow.skipped]).toEqual([["w", "W"]]);
      await first;
    } finally {
      Date.now = now;
      searchPending.w([]);
    }
  });

  it("a source skipped as slow frees the manga waiting for it", async () => {
    const slow = { after: 20, skipped: new Map<string, string>() };
    const first = scan({ key: "301", sources: sources("q"), slow });
    const second = scan({ key: "302", sources: sources("q"), slow });
    await Promise.all([first, second]);
    expect(searchCalls).toEqual(["q"]);
    expect(scanning$["302"].q.get()).toBeUndefined();
    searchPending.q([]);
  });

  it("missFor skips recent no-matches only", async () => {
    const probe = (id: string, over: Record<string, unknown>) => ({
      provider: id,
      providerName: id,
      latest: 0,
      count: 0,
      matched: false,
      errored: false,
      updatedAt: Date.now() - 1000,
      ...over,
    });
    probes$["201"].a.set(probe("a", {}));
    probes$["201"].b.set(probe("b", { errored: true }));
    probes$["201"].c.set(probe("c", { matched: true, latest: 3, count: 3 }));
    probes$["201"].d.set(probe("d", { updatedAt: Date.now() - 2 * DAY }));
    const done = scan({ sources: sources("a", "b", "c", "d"), missFor: DAY });
    await flush();
    expect(searchCalls.sort()).toEqual(["b", "c", "d"]);
    for (const id of ["b", "c", "d"]) searchPending[id]([]);
    await done;
  });

  it("a source stopped before its batch is never read", async () => {
    const ids = Array.from({ length: PARALLEL_BATCH + 1 }, (_, i) => `s${i}`);
    const last = ids[PARALLEL_BATCH];
    const done = scan({ sources: sources(...ids) });
    await flush();
    stopScan("201", last);
    for (const id of ids.slice(0, PARALLEL_BATCH)) searchPending[id]([]);
    await done;
    expect(searchCalls).not.toContain(last);
    expect(scanning$["201"].get()).toEqual({});
  });

  it("a second Scan all of the same manga is ignored", async () => {
    const first = scan({ sources: sources("a", "b") });
    await flush();
    const second = scan({ sources: sources("a", "b") });
    await flush();
    expect(search).toHaveBeenCalledTimes(2);
    searchPending.a([]);
    searchPending.b([]);
    await Promise.all([first, second]);
  });

  it("rescans of different sources run together", async () => {
    const first = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    const second = scan({ sources: sources("a", "b"), only: ["b"] });
    await flush();
    expect(search).toHaveBeenCalledTimes(2);
    expect(scanning$["201"].get()).toEqual({ a: true, b: true });
    searchPending.a([]);
    searchPending.b([]);
    await Promise.all([first, second]);
    expect(scanning$["201"].get()).toEqual({});
  });

  it("a rescan of a source already scanning is ignored", async () => {
    const first = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    const second = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    expect(search).toHaveBeenCalledTimes(1);
    searchPending.a([]);
    await Promise.all([first, second]);
  });

  it("a Scan all during a rescan probes every other source", async () => {
    const rescan = scan({ sources: sources("a", "b", "c"), only: ["a"] });
    await flush();
    const all = scan({ sources: sources("a", "b", "c") });
    await flush();
    expect(searchCalls).toEqual(["a", "b", "c"]);
    expect(startScanActivity).toHaveBeenLastCalledWith(
      expect.objectContaining({ total: 2 }),
    );
    searchPending.a([]);
    await rescan;
    // The rescan ending leaves the Scan all's flag on.
    expect(scanningAll$["201"].get()).toBe(true);
    searchPending.b([]);
    searchPending.c([]);
    await all;
    expect(scanningAll$["201"].get()).toBeUndefined();
    expect(scanning$["201"].get()).toEqual({});
  });

  it("isScanning holds while the scan runs, read at call time", async () => {
    expect(isScanning("201")).toBe(false);
    const done = scan({ sources: sources("a") });
    await flush();
    expect(isScanning("201")).toBe(true);
    expect(isScanning("2")).toBe(false);
    searchPending.a([]);
    await done;
    expect(isScanning("201")).toBe(false);
  });

  it("a scan all flags the manga and counts landings until it ends", async () => {
    const done = scan({ sources: sources("a", "b") });
    await flush();
    expect(scanningAll$["201"].get()).toBe(true);
    expect(scanProgress$["201"].get()).toEqual({ done: 0, total: 2 });
    searchPending.a([]);
    await flush();
    expect(scanningAll$["201"].get()).toBe(true);
    expect(scanProgress$["201"].get()).toEqual({ done: 1, total: 2 });
    searchPending.b([]);
    await done;
    expect(scanningAll$["201"].get()).toBeUndefined();
    expect(scanProgress$["201"].get()).toBeUndefined();
  });

  it("a scan reports each landing and ends with its matches", async () => {
    const done = scan({ sources: sources("a", "b") });
    await answer("a", [1]);
    searchPending.b([]);
    await done;
    expect(startScanActivity).toHaveBeenCalledWith({
      key: "201",
      name: "T",
      total: 2,
      source: undefined,
      cover: undefined,
      sources: sources("a", "b").map((s) => ({ ...s, state: "pending" })),
      onStop: expect.any(Function),
    });
    expect(activity.progress.mock.calls).toEqual([[1], [2]]);
    expect(activity.end.mock.calls).toEqual([[1]]);
  });

  it("a rescan names its source and ends even when the probe fails", async () => {
    const done = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    searchPending.a(["T"]);
    await flush();
    chaptersPending.a.reject(new Error("down"));
    await done;
    expect(startScanActivity).toHaveBeenCalledWith(
      expect.objectContaining({ total: 1, source: sources("a")[0] }),
    );
    expect(activity.end.mock.calls).toEqual([[0]]);
  });

  it("only a manga's own Scan all posts what it found", async () => {
    const own = scan({ sources: sources("a"), name: "Title A" });
    await flush();
    searchPending.a([]);
    await own;
    expect(startScanActivity.mock.lastCall?.[0]).toMatchObject({
      notifyNew: expect.any(Function),
    });

    const rescan = scan({
      sources: sources("a"),
      name: "Title A",
      only: ["a"],
    });
    await flush();
    searchPending.a([]);
    await rescan;
    expect(startScanActivity.mock.lastCall?.[0]).toMatchObject({
      notifyNew: undefined,
    });
  });

  it("a scan with only never flags a scan all", async () => {
    const done = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    expect(scanningAll$["201"].get()).toBeUndefined();
    searchPending.a([]);
    await done;
    expect(scanningAll$["201"].get()).toBeUndefined();
  });

  it("a recent probe is probed again", async () => {
    probes$["201"].a.set({
      provider: "a",
      providerName: "A",
      latest: 1,
      count: 1,
      matched: true,
      errored: false,
      updatedAt: Date.now() - 60_000,
    });
    const done = scan();
    await flush();
    expect(search).toHaveBeenCalledTimes(1);
    searchPending.a([]);
    await done;
  });

  it("auto-excludes after the scan, never the kept source", async () => {
    const done = scan({
      sources: sources("a", "b"),
      read: () => 50,
      keep: "a",
    });
    await answer("a", [5]);
    await answer("b", [5]);
    await done;
    const ex = exclusions$["201"].get();
    expect(ex.a).toBeUndefined();
    expect(ex.b.reason).toBe("outdated");
    expect(ex.b.updatedAt).toBe(probes$["201"].b.get().updatedAt);
  });

  it("the picked source with no match is auto-excluded, and the best source takes its place", async () => {
    source$[201].set({ sourceId: "a", manga: null });
    const done = scan({ sources: sources("a", "b"), keep: "a" });
    await flush();
    searchPending.a([]);
    await answer("b", [5]);
    await done;
    await flush();
    expect(exclusions$["201"].get().a.reason).toBe("not-matched");
    expect(source$[201].get()).toMatchObject({ sourceId: "b" });
  });

  it("a scan replaces its own pick with a better source, and Undo puts it back", async () => {
    const before = {
      sourceId: "a",
      manga: { url: "/a", title: "T" },
      auto: true,
    };
    source$[201].set(before);
    const done = scan({ sources: sources("a", "b"), keep: "a" });
    await answer("a", upTo(5));
    await answer("b", upTo(9));
    await done;
    expect(source$[201].get()).toMatchObject({ sourceId: "b", auto: true });
    expect(shown.mock.calls.at(-1)?.[0]).toBe("Now reading from B · +9");

    shown.mock.calls.at(-1)?.[1]?.action?.onAction();
    expect(source$[201].get()).toEqual(before);
  });

  it("a late Undo leaves a pick the user made after the scan", async () => {
    const done = scan({ sources: sources("a") });
    await answer("a", upTo(3));
    await done;
    source$[201].set({ sourceId: "c" });

    shown.mock.calls.at(-1)?.[1]?.action?.onAction();
    expect(source$[201].get()).toEqual({ sourceId: "c" });
  });

  it("a scan replaces a pick made by hand with a source further ahead, as a pick that syncs", async () => {
    const before = { sourceId: "a", manga: { url: "/a", title: "T" } };
    source$[201].set(before);
    const done = scan({ sources: sources("a", "b"), keep: "a" });
    await answer("a", upTo(5));
    await answer("b", upTo(6));
    await done;
    expect(source$[201].get()).toMatchObject({ sourceId: "b" });
    expect(source$[201].get()).not.toHaveProperty("auto");

    shown.mock.calls.at(-1)?.[1]?.action?.onAction();
    expect(source$[201].get()).toEqual(before);
  });

  it("a scan picks the source without a gap in the unread chapters", async () => {
    const done = scan({ sources: sources("a", "b"), read: () => 124 });
    await answer("a", [125, 126, 128]);
    await answer("b", [125, 126]);
    await done;
    expect(source$[201].get()).toMatchObject({ sourceId: "b" });
  });

  it("the pick toast counts only the chapters readable in order", async () => {
    const done = scan({ read: () => 124 });
    await answer("a", [125, 126, 127, 128, 133]);
    await done;
    expect(shown.mock.calls.at(-1)?.[0]).toBe("Now reading from A · +4");
  });

  it("a scan keeps a pick made by hand that is not behind", async () => {
    source$[201].set({ sourceId: "b", manga: { url: "/b", title: "T" } });
    const done = scan({ sources: sources("a", "b"), keep: "b" });
    await answer("a", [5]);
    await answer("b", [5]);
    await done;
    expect(source$[201].get()).toMatchObject({ sourceId: "b" });
  });

  it("Undo of a first pick leaves the manga with no source", async () => {
    const done = scan({ sources: sources("a") });
    await answer("a", [3]);
    await done;
    expect(source$[201].get()).toMatchObject({ sourceId: "a", auto: true });

    shown.mock.calls.at(-1)?.[1]?.action?.onAction();
    expect(source$[201].get()).toBeUndefined();
  });

  it("a source picked during the scan is never auto-excluded", async () => {
    const done = scan({
      sources: sources("a", "b"),
      read: () => 50,
      keep: "a",
    });
    source$[201].set({ sourceId: "b" });
    await answer("a", [5]);
    await answer("b", [5]);
    await done;
    const ex = exclusions$["201"].get();
    expect(ex.b).toBeUndefined();
    expect(ex.a.reason).toBe("outdated");
  });

  it("auto-exclusion uses the read when the source lands", async () => {
    let read = 0;
    const done = scan({
      sources: sources("a", "b"),
      read: () => read,
      keep: "a",
    });
    // the reader raises progress while the scan runs
    read = 50;
    await answer("a", [5]);
    await answer("b", [5]);
    await done;
    expect(exclusions$["201"].get()?.b?.reason).toBe("outdated");
  });

  it("an error must repeat", async () => {
    probes$["201"].a.set({
      provider: "a",
      providerName: "A",
      latest: 0,
      count: 0,
      matched: false,
      errored: true,
      updatedAt: 1,
    });
    probes$["201"].b.set({
      provider: "b",
      providerName: "B",
      latest: 9,
      count: 3,
      matched: true,
      errored: false,
      updatedAt: 1,
    });
    const done = scan({ sources: sources("a", "b") });
    await flush();
    // a search that returns a hit and then fails its chapters read is an error
    searchPending.a(["T"]);
    searchPending.b(["T"]);
    await flush();
    chaptersPending.a.reject(new Error("x"));
    chaptersPending.b.reject(new Error("x"));
    await done;
    const ex = exclusions$["201"].get();
    expect(ex.a.reason).toBe("error-found");
    expect(ex.b).toBeUndefined();
  });

  it("a rescan doesn't recheck expired exclusions", async () => {
    const old = {
      reason: "outdated" as const,
      updatedAt: Date.now() - 8 * 86_400_000,
    };
    exclusions$["201"].b.set(old);
    const done = scan({ sources: sources("a", "b"), only: ["a"] });
    await flush();
    expect(searchCalls).toEqual(["a"]);
    searchPending.a([]);
    await done;
    expect(exclusions$["201"].b.get()).toEqual(old);
  });

  it("scan all rechecks an expired auto-exclusion", async () => {
    exclusions$["201"].a.set({
      reason: "outdated",
      updatedAt: Date.now() - 8 * 86_400_000,
    });
    const done = scan({ sources: sources("a") });
    await answer("a", [40]);
    await done;
    expect(exclusions$["201"].a.get().deletedAt).toBeDefined();
  });

  it("a source is judged as it lands, not when the others end", async () => {
    const done = scan({ sources: sources("a", "b") });
    await flush();
    searchPending.a([]);
    await flush();
    expect(exclusions$["201"].a.get().reason).toBe("not-matched");
    expect(scanning$["201"].b.get()).toBe(true);
    await answer("b", [5]);
    await done;
  });

  it("a rescan of a source excluded by itself checks it again", async () => {
    exclusions$["201"].a.set({ reason: "not-matched", updatedAt: Date.now() });
    const done = scan({ sources: sources("a"), only: ["a"] });
    await answer("a", [5]);
    await done;
    expect(exclusions$["201"].a.get().deletedAt).toBeDefined();
  });

  it("a rescan leaves a source excluded by hand excluded", async () => {
    exclusions$["201"].a.set({ reason: "other", updatedAt: 1 });
    pins$["201"].a.set({ updatedAt: 1 });
    const done = scan({ sources: sources("a"), only: ["a"] });
    await answer("a", [5]);
    await done;
    expect(exclusions$["201"].a.get().deletedAt).toBeUndefined();
  });

  it("a rechecked source included during the scan stays included", async () => {
    exclusions$["201"].a.set({
      reason: "not-matched",
      updatedAt: Date.now() - 8 * 86_400_000,
    });
    const done = scan({ sources: sources("a", "b") });
    await flush();
    searchPending.a([]);
    await flush();
    decideByHand("201", "a", false, "other");
    await answer("b", [5]);
    await done;
    expect(exclusions$["201"].a.get().deletedAt).toBeDefined();
    expect(pins$["201"].a.get().deletedAt).toBeUndefined();
  });

  it("returns scanned false when nothing is left to scan", async () => {
    exclusions$["201"].a.set({ reason: "other", updatedAt: Date.now() });
    // Excluded, not recent: the Reading summary leaves it out of "checked recently".
    expect(await scan()).toEqual({ scanned: false, recent: false });
    expect(startScanActivity).not.toHaveBeenCalled();
  });

  it("returns scanned false when a Scan all already runs", async () => {
    const first = scan();
    await flush();
    expect(await scan()).toEqual({ scanned: false });
    searchPending.a([]);
    await first;
  });

  it("freshFor skips sources probed within it", async () => {
    const probe = (id: string, updatedAt: number) => ({
      provider: id,
      providerName: id,
      latest: 1,
      count: 1,
      matched: true,
      errored: false,
      updatedAt,
    });
    probes$["201"].a.set(probe("a", Date.now() - 1000));
    probes$["201"].b.set(probe("b", Date.now() - 2 * RECENT_SCAN_MS));
    const done = scan({
      sources: sources("a", "b"),
      freshFor: RECENT_SCAN_MS,
    });
    await flush();
    expect(searchCalls).toEqual(["b"]);
    expect(startScanActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        total: 1,
        sources: [expect.objectContaining({ id: "b", state: "pending" })],
      }),
    );
    searchPending.b([]);
    await done;
  });

  it("returns scanned false when every target is fresh", async () => {
    probes$["201"].a.set({
      provider: "a",
      providerName: "A",
      latest: 1,
      count: 1,
      matched: true,
      errored: false,
      updatedAt: Date.now() - 1000,
    });
    expect(await scan({ freshFor: RECENT_SCAN_MS })).toEqual({
      scanned: false,
      recent: true,
    });
    expect(startScanActivity).not.toHaveBeenCalled();
    expect(searchCalls).toEqual([]);
  });

  it("an injected activity replaces startScanActivity and the pick toast", async () => {
    const before = {
      sourceId: "a",
      manga: { url: "/a", title: "T" },
      auto: true,
    };
    source$[201].set(before);
    const start = mock((_args: unknown) => activity);
    const done = scan({
      sources: sources("a", "b"),
      keep: "a",
      activity: start,
    });
    await answer("a", upTo(5));
    await answer("b", upTo(9));
    const result = await done;
    expect(startScanActivity).not.toHaveBeenCalled();
    expect(start.mock.calls[0]?.[0]).toMatchObject({ total: 2 });
    expect(shown).not.toHaveBeenCalled();
    expect(result).toEqual({
      scanned: true,
      picked: { id: "b", previous: before },
    });
  });

  it("grew starts past the reach before the scan, and is unset on a first match or when it found nothing", async () => {
    const reading = { read: () => 3, sources: sources("a") };
    let done = scan(reading);
    await answer("a", upTo(5));
    expect((await done).grew).toBeUndefined();
    done = scan(reading);
    await answer("a", upTo(8));
    expect((await done).grew).toBe(5);
    done = scan(reading);
    await answer("a", upTo(8));
    expect((await done).grew).toBeUndefined();
  });

  it("an offset changed during the scan is no news", async () => {
    const reading = { key: "205", read: () => 3, sources: sources("a") };
    let done = scan(reading);
    await answer("a", upTo(5));
    await done;
    done = scan(reading);
    setChapterOffset("205", "a", 0);
    await answer("a", upTo(8));
    expect((await done).grew).toBeUndefined();
    setChapterOffset("205", "a", undefined);
  });

  it("a page counted with another offset than its last probe is no news", async () => {
    // The page's title names a prequel of 2 and AniList has no count.
    setPrequels("206", { prequels: [{ id: 1, titles: ["T"], chapters: 2 }] });
    probes$["206"].a.set({
      provider: "a",
      providerName: "A",
      latest: 5,
      count: 5,
      matched: true,
      errored: false,
      offset: 0,
      updatedAt: 1,
    });
    seenReach$["206"].set({ reach: 9, source: "a" });
    const done = scan({ key: "206", read: () => 3, sources: sources("a") });
    await answer("a", upTo(9));
    expect(await done).not.toHaveProperty("grew");
    expect(probes$["206"].a.peek()).toMatchObject({ latest: 7, offset: 2 });
    // Its numbers moved: the reach now, not the higher of the two
    expect(seenReach$["206"].peek()).toEqual({ reach: 7, source: "a" });
  });

  it("still tells of a source that grew while another's offset moved", async () => {
    setPrequels("208", { prequels: [{ id: 1, titles: ["T"], chapters: 2 }] });
    const probe = (id: string, latest: number, offset: number) => ({
      provider: id,
      providerName: id,
      latest,
      count: latest,
      matched: true,
      errored: false,
      offset,
      updatedAt: 1,
    });
    probes$["208"].set({ a: probe("a", 5, 0), b: probe("b", 3, 2) });
    const done = scan({
      key: "208",
      read: () => 3,
      sources: sources("a", "b"),
    });
    // a's 7 is its old 9 renumbered; b's 7 is new.
    await answer("a", upTo(9));
    await answer("b", upTo(9));
    expect((await done).grew).toBe(5);
  });

  describe("seen reach", () => {
    const matched = (id: string, latest: number, offset = 0) => ({
      provider: id,
      providerName: id,
      latest,
      count: latest,
      matched: true,
      errored: false,
      offset,
      updatedAt: 1,
    });
    const failed = (id: string) => ({
      ...matched(id, 0),
      count: 0,
      matched: false,
      errored: true,
    });
    const seen = (reach: number, source: string) => ({ reach, source });
    async function fail(id: string) {
      await flush();
      searchPending[id](["T"]);
      await flush();
      chaptersPending[id].reject(new Error("down"));
    }

    it("a source that failed at the last scan doesn't tell its chapters again", async () => {
      probes$["211"].set({ a: matched("a", 8), b: matched("b", 6) });
      seenReach$["211"].set(seen(8, "a"));
      const reading = {
        key: "211",
        read: () => 3,
        sources: sources("a", "b"),
      };
      let done = scan(reading);
      await fail("a");
      await answer("b", upTo(6));
      expect(await done).not.toHaveProperty("grew");
      expect(probes$["211"].a.peek()).toMatchObject({ errored: true });
      expect(seenReach$["211"].peek()).toEqual(seen(8, "a"));
      done = scan(reading);
      await answer("a", upTo(8));
      await answer("b", upTo(6));
      expect(await done).not.toHaveProperty("grew");
    });

    it("a source that found no match at the last scan doesn't tell its chapters again", async () => {
      probes$["219"].a.set({ ...matched("a", 0), count: 0, matched: false });
      seenReach$["219"].set(seen(8, "a"));
      const done = scan({ key: "219", read: () => 3, sources: sources("a") });
      await answer("a", upTo(8));
      expect(await done).not.toHaveProperty("grew");
    });

    it("a manga whose sources all failed last time still tells of new ones", async () => {
      probes$["212"].set({ a: failed("a") });
      seenReach$["212"].set(seen(5, "a"));
      const done = scan({ key: "212", read: () => 3, sources: sources("a") });
      await answer("a", upTo(8));
      expect((await done).grew).toBe(5);
      expect(seenReach$["212"].peek()).toEqual(seen(8, "a"));
    });

    it("is kept from the first match on, and still no news then", async () => {
      const done = scan({ key: "213", read: () => 3, sources: sources("a") });
      await answer("a", upTo(5));
      expect(await done).not.toHaveProperty("grew");
      expect(seenReach$["213"].peek()).toEqual(seen(5, "a"));
    });

    it("a rescan that ends first doesn't hide what the Scan all found", async () => {
      probes$["218"].set({ a: matched("a", 10), b: matched("b", 9) });
      seenReach$["218"].set(seen(10, "a"));
      const reading = {
        key: "218",
        read: () => 3,
        sources: sources("a", "b"),
      };
      const all = scan(reading);
      await answer("a", upTo(12));
      await until(() => !scanning$["218"].a.peek());
      const rescan = scan({ ...reading, only: ["a"] });
      await answer("a", upTo(12));
      expect(await rescan).not.toHaveProperty("grew");
      expect(seenReach$["218"].peek()).toEqual(seen(12, "a"));
      await answer("b", upTo(9));
      expect((await all).grew).toBe(10);
    });

    it("isn't kept once its source counts as a wrong page", async () => {
      probes$["222"].set({
        w: matched("w", 150),
        b: matched("b", 40),
        c: matched("c", 41),
      });
      seenReach$["222"].set(seen(150, "w"));
      const done = scan({
        key: "222",
        read: () => 30,
        sources: sources("w", "b", "c"),
      });
      await answer("w", upTo(150));
      await answer("b", upTo(45));
      await answer("c", upTo(41));
      expect((await done).grew).toBe(41);
      expect(seenReach$["222"].peek()).toEqual(seen(45, "b"));
    });

    it("isn't kept once its source's page counted from 1 stops counting", async () => {
      probes$["224"].set({
        u: { ...matched("u", 121), unsure: true },
        p: matched("p", 38),
      });
      seenReach$["224"].set(seen(121, "u"));
      const done = scan({
        key: "224",
        read: () => 30,
        sources: sources("u", "p"),
        only: ["p"],
      });
      await answer("p", upTo(41));
      expect((await done).grew).toBe(38);
      expect(seenReach$["224"].peek()).toEqual(seen(41, "p"));
    });

    it("keeps a failed source's reach while another's offset moves", async () => {
      // The pages' title names a prequel of 2: a was counted from 1 before.
      setPrequels("221", { prequels: [{ id: 1, titles: ["T"], chapters: 2 }] });
      probes$["221"].set({ a: matched("a", 5), b: matched("b", 8, 2) });
      seenReach$["221"].set(seen(8, "b"));
      const reading = {
        key: "221",
        read: () => 3,
        sources: sources("a", "b"),
      };
      let done = scan(reading);
      await answer("a", upTo(9));
      await fail("b");
      expect(await done).not.toHaveProperty("grew");
      expect(probes$["221"].a.peek()).toMatchObject({ latest: 7, offset: 2 });
      expect(seenReach$["221"].peek()).toEqual(seen(8, "b"));
      done = scan(reading);
      await answer("a", upTo(9));
      await answer("b", upTo(10));
      expect(await done).not.toHaveProperty("grew");
    });

    it("tells of chapters another device's scan found first", async () => {
      probes$["225"].a.set(matched("a", 10));
      seenReach$["225"].set(seen(8, "a"));
      const done = scan({ key: "225", read: () => 3, sources: sources("a") });
      await answer("a", upTo(10));
      expect((await done).grew).toBe(8);
    });

    // A known limit: chapters past a missing one were seen but not counted.
    it("tells older chapters when the progress crosses a missing one", async () => {
      const pages = [...upTo(10), ...upTo(20).slice(11)];
      probes$["223"].a.set({ ...matched("a", 20), gaps: [11] });
      seenReach$["223"].set(seen(10, "a"));
      const done = scan({
        key: "223",
        read: () => 11,
        sources: sources("a"),
      });
      await answer("a", pages);
      expect((await done).grew).toBe(11);
    });

    it("is forgotten when the numbers or sources that count change", () => {
      for (const key of ["214", "215", "216"])
        seenReach$[key].set(seen(9, "a"));
      setChapterOffset("214", "a", 1);
      decideByHand("215", "a", true, "other");
      setManual("216", "a", { url: "/a", title: "T", thumbnailUrl: null });
      expect(seenReach$.peek()).toEqual({});
      setChapterOffset("214", "a", undefined);
      clearManual("216", "a");
    });
  });

  it("tells nothing of a source first counted with an offset now", async () => {
    setPrequels("210", { prequels: [{ id: 1, titles: ["T"], chapters: 2 }] });
    setChapterOffset("210", "a", 0);
    const probe = (id: string, latest: number, offset?: number) => ({
      provider: id,
      providerName: id,
      latest,
      count: latest,
      matched: true,
      errored: false,
      ...(offset !== undefined && { offset }),
      updatedAt: 1,
    });
    probes$["210"].set({ a: probe("a", 7), b: probe("b", 3, 2) });
    const done = scan({
      key: "210",
      read: () => 3,
      sources: sources("a", "b"),
    });
    // a's 9 may be its old numbers, counted with no offset kept.
    await answer("a", upTo(9));
    await answer("b", upTo(5));
    expect(await done).not.toHaveProperty("grew");
  });

  it("picks no source by a probe counted before the season's offsets", async () => {
    setPrequels("207", { prequels: [{ id: 1, titles: ["X"], chapters: 81 }] });
    const probe = (id: string, latest: number, offset?: number) => ({
      provider: id,
      providerName: id,
      latest,
      count: latest,
      matched: true,
      errored: false,
      ...(offset !== undefined && { offset }),
      updatedAt: 1,
    });
    probes$["207"].set({ a: probe("a", 102), b: probe("b", 21, 81) });
    expect(autoPick("207", sources("a", "b"), titles, 0)?.picked.id).toBe("b");
    probes$["207"].b.set(probe("b", 21));
    expect(autoPick("207", sources("a", "b"), titles, 0)).toBeUndefined();
  });

  it("never picks a page counted from 1 for want of a sign over a placed one", () => {
    setPrequels("209", { prequels: [{ id: 1, titles: ["X"], chapters: 81 }] });
    const probe = (id: string, latest: number, offset: number) => ({
      provider: id,
      providerName: id,
      latest,
      count: latest,
      matched: true,
      errored: false,
      offset,
      updatedAt: 1,
    });
    probes$["209"].set({
      a: { ...probe("a", 30, 0), unsure: true },
      b: probe("b", 21, 81),
    });
    expect(autoPick("209", sources("a", "b"), titles, 0)?.picked.id).toBe("b");
    // Nor counts toward +N, reach or notifications.
    expect(Object.keys(countedProbes("209", probes$["209"].peek()))).toEqual([
      "b",
    ]);
  });

  it("marks each source scanning, then by its probe", async () => {
    const done = scan({ read: () => 0 });
    await flush();
    expect(activity.mark.mock.calls).toEqual([["a", { state: "scanning" }]]);
    await answer("a", [1, 2, 3]);
    await done;
    expect(activity.mark).toHaveBeenLastCalledWith("a", {
      state: "found",
      unread: 3,
    });
  });

  it("stopScanAll frees every running source", async () => {
    const last = {
      provider: "b",
      providerName: "B",
      latest: 7,
      count: 7,
      matched: true,
      errored: false,
      updatedAt: 1,
    };
    probes$["201"].b.set(last);
    const done = scan({ sources: sources("a", "b"), read: () => 5 });
    await flush();
    stopScanAll("201");
    expect(isScanning("201")).toBe(false);
    await done;
    expect(probes$["201"].b.get()).toEqual(last);
    expect(probes$["201"].a.get()).toBeUndefined();
    // Each stopped source shows its last probe, or pending without one.
    expect(activity.mark).toHaveBeenCalledWith("a", { state: "pending" });
    expect(activity.mark).toHaveBeenCalledWith("b", {
      state: "found",
      unread: 2,
    });
  });

  it("without an activity, the pick toast still shows", async () => {
    const done = scan();
    await answer("a", upTo(3));
    expect((await done).picked).toEqual({ id: "a", previous: undefined });
    expect(shown.mock.calls.at(-1)?.[0]).toBe("Now reading from A · +3");
  });
});

describe("a manual page removed while it is read", () => {
  it("stores none of its chapters", async () => {
    setManual("1301", "m", { url: "/gone", title: "Gone", thumbnailUrl: null });
    const done = probeSource("1301", { id: "m", name: "M" }, titles);
    await flush();
    clearManual("1301", "m");
    chaptersPending.m.resolve({ chapters: [ch("Ch.3", 3)] });
    expect(await done).toMatchObject({ matched: false });
    await flush();
    expect(memoryStorage.entries["1301/m"]).toBeUndefined();
  });
});

describe("title takes", () => {
  const rail = (title: string) => ({
    status: "done" as const,
    mangas: [{ url: `/${title}`, title, thumbnailUrl: null }],
    page: 1,
    hasNextPage: false,
    loadingMore: false,
  });
  const named = (id: string) => ({ id, name: id.toUpperCase() });
  const known = { search: [], all: ["Dark Lady"] };

  it("takes a known title in the loaded results of sources free to take it", () => {
    titleSearch$["1401"].set({
      a: rail("Dark Lady"),
      b: rail("Dark Lady"),
      c: rail("Dark Lady"),
      d: rail("Dark Lady"),
      e: rail("Dark Lady"),
      g: rail("Dark Lady"),
      f: rail("Other"),
    });
    scanning$["1401"].b.set(true);
    setManual("1401", "c", { url: "/mine", title: "Mine", thumbnailUrl: null });
    probes$["1401"].d.set({
      provider: "d",
      providerName: "D",
      latest: 9,
      count: 9,
      matched: true,
      errored: false,
      updatedAt: 1,
    });
    exclusions$["1401"].set({
      e: { reason: "other", updatedAt: 1 },
      g: { reason: "not-matched", updatedAt: 1 },
    });
    pins$["1401"].set({ e: { updatedAt: 1 } });
    expect(takeByTitle("1401", known, named)).toEqual(["a", "g"]);
    expect(readManual("1401", "a")).toMatchObject({
      url: "/Dark Lady",
      by: "title",
    });
    expect(readManual("1401", "e")).toBeUndefined();
  });

  it("forgets a take for good and leaves a match picked by hand alone", () => {
    titleSearch$["1402"].set({ a: rail("Dark Lady") });
    expect(takeByTitle("1402", known, named)).toEqual(["a"]);
    forgetByTitle("1402", "a", named);
    expect(readManual("1402", "a")).toBeUndefined();
    expect(probes$["1402"].a.peek()).toMatchObject({ matched: false });
    expect(takeByTitle("1402", known, named)).toEqual([]);
    setManual("1402", "c", { url: "/mine", title: "Mine", thumbnailUrl: null });
    forgetByTitle("1402", "c", named);
    expect(readManual("1402", "c")?.url).toBe("/mine");
  });

  it("keeps a scan's pick automatic when its take is forgotten", () => {
    titleSearch$["1403"].set({ a: rail("Dark Lady") });
    takeByTitle("1403", known, named);
    source$[1403].set({
      sourceId: "a",
      manga: { url: "/Dark Lady", title: "Dark Lady" },
      auto: true,
    });
    forgetByTitle("1403", "a", named);
    expect(source$[1403].peek()).toEqual({
      sourceId: "a",
      manga: null,
      auto: true,
    });
  });
});

describe("auto pick", () => {
  it("picks the best source when a scan ends and none is chosen", async () => {
    const done = scan({ key: "1501", sources: sources("a", "b") });
    await answer("a", [1, 2]);
    await answer("b", [1, 2, 3]);
    await done;
    await flush();
    expect(source$[1501].peek()).toMatchObject({
      sourceId: "b",
      manga: { url: "/b" },
    });
  });

  it("leaves out +N when the pick has nothing new", async () => {
    const done = scan({ key: "1503", sources: sources("a"), read: () => 2 });
    await answer("a", [1, 2]);
    await done;
    expect(shown.mock.calls.at(-1)?.[0]).toBe("Now reading from A");
  });

  it("picks nothing when auto-pick is off", async () => {
    settings$.sources.autoPick.set(false);
    try {
      const done = scan({ key: "1504", sources: sources("a") });
      await answer("a", [1]);
      await done;
      expect(source$[1504].peek()).toBeUndefined();
    } finally {
      settings$.sources.autoPick.set(true);
    }
  });

  it("picks even when the runtime never says which hosts challenged", async () => {
    hostsReply = () => new Promise(() => {});
    try {
      const done = scan({ key: "1505", sources: sources("a") });
      await answer("a", [1]);
      jest.useFakeTimers();
      for (let i = 0; i < 20; i++) await Promise.resolve();
      jest.advanceTimersByTime(10_000);
      jest.useRealTimers();
      // Bounded, so a scan stuck on the runtime fails here instead of hanging.
      await Promise.race([done, new Promise((r) => setTimeout(r, 500))]);
      expect(source$[1505].peek()).toMatchObject({ sourceId: "a" });
    } finally {
      jest.useRealTimers();
      hostsReply = async () => [];
    }
  });

  it("keeps a source the user chose over one that only wins a tie", async () => {
    source$[1502].set({ sourceId: "b", manga: { url: "/b", title: "T" } });
    const done = scan({ key: "1502", sources: sources("a", "b") });
    await answer("a", [1, 2, 3]);
    await answer("b", [1, 2, 3]);
    await done;
    await flush();
    expect(source$[1502].peek()).toMatchObject({ sourceId: "b" });
  });
});

describe("title takes and the search", () => {
  const rail = (title: string) => ({
    status: "done" as const,
    mangas: [{ url: `/${title}`, title, thumbnailUrl: null }],
    page: 1,
    hasNextPage: false,
    loadingMore: false,
  });
  const named = (id: string) => ({ id, name: id.toUpperCase() });

  it("ends the title search of the sources it takes", () => {
    titleSearch$["1601"].set({ a: rail("Dark Lady"), b: rail("Other") });
    takeByTitle("1601", { search: [], all: ["Dark Lady"] }, named);
    expect(titleSearch$["1601"].a.peek()).toBeUndefined();
    expect(titleSearch$["1601"].b.peek()).toBeDefined();
  });

  it("leaves the chosen source picked, with no match, when its take is undone", () => {
    titleSearch$["1602"].set({ a: rail("Dark Lady") });
    takeByTitle("1602", { search: [], all: ["Dark Lady"] }, named);
    source$[1602].set({
      sourceId: "a",
      manga: { url: "/Dark Lady", title: "Dark Lady" },
    });
    forgetByTitle("1602", "a", named);
    expect(source$[1602].peek()).toEqual({ sourceId: "a", manga: null });
  });
});

describe("a sequel's page that numbers on from its prequel", () => {
  it("probes it in the sequel's numbers", async () => {
    setPrequels("1301", {
      prequels: [{ id: 1, titles: ["Season One"], chapters: 81 }],
    });
    memoryStorage.entries["1301/so1"] = {
      manga: { url: "/s", title: "Season One" },
      chapters: [],
    };
    const done = probeSource("1301", { id: "so1", name: "S" }, titles);
    await until(() => !!chaptersPending.so1);
    chaptersPending.so1.resolve({
      chapters: [ch("c121", 121), ch("c81", 81)],
    });
    expect(await done).toMatchObject({ matched: true, latest: 40 });
  });

  it("renumbers a stored probe when its offset changes, keeping its time", async () => {
    memoryStorage.entries["1302/so2"] = {
      manga: { url: "/s", title: "Season One" },
      chapters: [ch("c121", 121), ch("c120", 120)],
    };
    const probe = {
      provider: "so2",
      providerName: "S",
      latest: 121,
      count: 2,
      matched: true,
      errored: false,
      gaps: Array.from({ length: 20 }, (_, i) => 119 - i),
      updatedAt: 5,
    };
    probes$["1302"].so2.set(probe);
    setChapterOffset("1302", "so2", 81);
    await until(() => probes$["1302"].so2.peek()?.latest === 40);
    expect(probes$["1302"].so2.peek()).toMatchObject({
      latest: 40,
      offset: 81,
      updatedAt: 5,
    });
    expect(probes$["1302"].so2.peek()?.gaps).toHaveLength(20);
    // One counted from another list (another device's) keeps its numbers.
    probes$["1302"].so2.set({ ...probe, latest: 150, count: 40, offset: 0 });
    setChapterOffset("1302", "so2", 82);
    await flush();
    await flush();
    expect(probes$["1302"].so2.peek()).toMatchObject({
      latest: 150,
      offset: 0,
    });
    setChapterOffset("1302", "so2", undefined);
  });

  it("marks only probes from before they kept their offset", async () => {
    setPrequels("1307", {
      prequels: [{ id: 1, titles: ["Season One"], chapters: 81 }],
    });
    memoryStorage.entries["1307/so7"] = {
      manga: { url: "/s", title: "Season One" },
      chapters: [ch("c121", 121), ch("c120", 120)],
    };
    const old = {
      provider: "so7",
      providerName: "S",
      latest: 121,
      count: 2,
      matched: true,
      errored: false,
      gaps: Array.from({ length: 20 }, (_, i) => 119 - i),
      updatedAt: 5,
    };
    probes$["1307"].so7.set({ ...old, offset: 0 });
    await renumberProbes("1307", true);
    expect(probes$["1307"].so7.peek()).toMatchObject({ latest: 121 });
    probes$["1307"].so7.set(old);
    await renumberProbes("1307", true);
    expect(probes$["1307"].so7.peek()).toMatchObject({
      latest: 40,
      offset: 81,
    });
    // Counted at 81 by a build that didn't keep the offset.
    const { offset: _, ...unmarked } = probes$["1307"].so7.peek() ?? old;
    probes$["1307"].so7.set(unmarked);
    await renumberProbes("1307", true);
    expect(probes$["1307"].so7.peek()).toMatchObject({
      latest: 40,
      offset: 81,
    });
  });

  it("recounts a finished manga's probes as its end moves", async () => {
    const finished = (chapters: number) =>
      setPrequels("1308", { chapters, sequel: true, prequels: [] });
    finished(81);
    await flush();
    memoryStorage.entries["1308/so8"] = {
      manga: { url: "/s", title: "S" },
      chapters: [ch("c84", 84), ch("c82", 82), ch("c80", 80)],
    };
    const probe = {
      providerName: "S",
      matched: true,
      errored: false,
      offset: 0,
      updatedAt: 5,
    };
    // Counted before the end was kept: its list gives it back, so recounted
    // (a cap would claim 81).
    probes$["1308"].so8.set({
      ...probe,
      provider: "so8",
      latest: 84,
      count: 3,
      gaps: [83, 81, ...Array.from({ length: 18 }, (_, i) => 79 - i)],
    });
    // Another device's, with no list here: stopped at the end.
    probes$["1308"].so9.set({
      ...probe,
      provider: "so9",
      latest: 90,
      count: 89,
      gaps: [85, 70],
    });
    await renumberProbes("1308");
    expect(probes$["1308"].so8.peek()).toMatchObject({ latest: 80, end: 81 });
    expect(probes$["1308"].so9.peek()).toMatchObject({
      latest: 81,
      count: 81,
      end: 81,
      gaps: [70],
    });
    // AniList's total corrected up, then the manga running again.
    finished(83);
    await renumberProbes("1308");
    expect(probes$["1308"].so8.peek()).toMatchObject({ latest: 82, end: 83 });
    setPrequels("1308", { prequels: [] });
    await renumberProbes("1308");
    expect(probes$["1308"].so8.peek()?.latest).toBe(84);
    expect(probes$["1308"].so8.peek()?.end).toBeUndefined();
  });

  it("takes the prequel's own page for no match and stores nothing", async () => {
    // The page found carries the prequel's title, "T".
    setPrequels("1304", { prequels: [{ id: 1, titles: ["T"], chapters: 81 }] });
    const done = probeSource("1304", { id: "so4", name: "S" }, titles);
    await until(() => !!searchPending.so4);
    searchPending.so4(["T"]);
    await until(() => !!chaptersPending.so4);
    chaptersPending.so4.resolve({ chapters: [ch("c81", 81), ch("c80", 80)] });
    expect(await done).toMatchObject({ matched: false });
    expect(memoryStorage.entries["1304/so4"]).toBeUndefined();
  });

  it("keeps a page the user numbered, even past its last chapter", async () => {
    memoryStorage.entries["1305/so5"] = {
      manga: { url: "/s", title: "T" },
      chapters: [],
    };
    setChapterOffset("1305", "so5", 200);
    const done = probeSource("1305", { id: "so5", name: "S" }, titles);
    await until(() => !!chaptersPending.so5);
    chaptersPending.so5.resolve({ chapters: [ch("c121", 121)] });
    expect(await done).toMatchObject({ matched: true });
  });

  it("rejects a read of the prequel's page alone, stored or fetched", async () => {
    setPrequels("1306", { prequels: [{ id: 1, titles: ["T"], chapters: 81 }] });
    const page = {
      manga: { url: "/s", title: "T" },
      chapters: [ch("c81", 81)],
    };
    memoryStorage.entries["1306/so6"] = page;
    const stored = await readChapters("1306", "so6");
    if (!stored) throw new Error("not stored");
    const source = { id: "so6", name: "S" };
    expect(rejectPrequelPage("1306", source, page.manga, stored.chapters)).toBe(
      true,
    );
    expect(probes$["1306"].so6.peek()).toMatchObject({ matched: false });
    await until(() => memoryStorage.entries["1306/so6"] === undefined);
    // This manga's chapter on it, or an offset the user set, keeps it.
    expect(rejectPrequelPage("1306", source, page.manga, [ch("c82", 82)])).toBe(
      false,
    );
    setChapterOffset("1306", "so6", 81);
    expect(rejectPrequelPage("1306", source, page.manga, page.chapters)).toBe(
      false,
    );
  });

  it("searches the prequel's titles last, matching only those", async () => {
    searchCalls.length = 0;
    const done = probeSource(
      "1303",
      { id: "so3", name: "P" },
      {
        search: ["Season Three"],
        all: ["Season Three"],
        prequel: { search: ["Season One"], all: ["Season One"] },
      },
    );
    await until(() => !!searchPending.so3);
    const first = searchPending.so3;
    first(["Season One", "Something Else"]);
    await until(() => searchPending.so3 !== first);
    searchPending.so3(["Season One"]);
    await until(() => !!chaptersPending.so3);
    chaptersPending.so3.resolve({ chapters: [ch("c82", 82)] });
    expect(await done).toMatchObject({ matched: true });
    expect(searchCalls.filter((id) => id === "so3")).toHaveLength(2);
  });
});
