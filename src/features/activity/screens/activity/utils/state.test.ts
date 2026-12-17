import { afterEach, describe, expect, mock, test } from "bun:test";
import type { MangaKey } from "@/features/manga/utils/manga-key";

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

const { downloadQueue$ } = await import("@/features/downloads");
const {
  canMoveUp,
  downloadsFailed,
  downloadsView$,
  expanded$,
  hasScans,
  openGroupIds,
  openGroups,
} = await import("./state");
const { downloadIds, groupDownloadIds } = await import(
  "@/features/activity/utils/ids"
);

type State = "queued" | "running" | "failed";
const entry = (key: string, order: number, state: State) => ({
  key,
  order,
  state,
  manga: { id: 41, title: "Manga" },
  source: { id: "source-1", name: "Source A" },
  chapter: { url: key, name: key, number: 1, scanlator: null, memo: null },
});

afterEach(() => {
  downloadQueue$.set({});
  expanded$.set({});
});

describe("downloads", () => {
  test("are not scans", () => {
    downloadQueue$.k1.set(entry("k1", 0, "queued"));
    expect(hasScans()).toBe(false);
  });

  test("have failed ones while any entry failed", () => {
    downloadQueue$.k1.set(entry("k1", 0, "queued"));
    expect(downloadsFailed()).toBe(false);
    downloadQueue$.k2.set(entry("k2", 1, "failed"));
    expect(downloadsFailed()).toBe(true);
  });

  test("group by manga and source, in the order of each first chapter", () => {
    downloadQueue$.set({
      k1: entry("k1", 2, "failed"),
      k2: entry("k2", 0, "running"),
      k3: { ...entry("k3", 1, "queued"), source: { id: "s2", name: "B" } },
      k4: { ...entry("k4", 3, "queued"), manga: { id: 42, title: "Other" } },
    });
    expect(downloadIds()).toBe("41/source-1,41/s2,42/source-1");
    expect(groupDownloadIds("41/source-1")).toBe("k2,k1");
    expect(groupDownloadIds("41/s2")).toBe("k3");
  });

  test("list an open group's chapters in queue order", () => {
    downloadQueue$.set({
      k1: entry("k1", 2, "queued"),
      k2: entry("k2", 0, "running"),
      k3: { ...entry("k3", 1, "queued"), source: { id: "s2", name: "B" } },
    });
    expect(openGroupIds()).toBe("");
    expanded$["41/source-1"].set(true);
    expanded$["41/gone"].set(true);
    expect(openGroupIds()).toBe("41/source-1=k2,k1");
    expect(openGroups(openGroupIds())).toEqual({ "41/source-1": ["k2", "k1"] });
    expanded$["41/s2"].set(true);
    expect(openGroups(openGroupIds())).toEqual({
      "41/source-1": ["k2", "k1"],
      "41/s2": ["k3"],
    });
    expect(openGroups("")).toEqual({});
  });

  test("open a local manga's group under its key", () => {
    const local = { id: 41, key: "local:41" as MangaKey, title: "Local" };
    downloadQueue$.set({
      "local:41/source-1/a": {
        ...entry("local:41/source-1/a", 0, "queued"),
        manga: local,
      },
    });
    expanded$["local:41/source-1"].set(true);
    expect(openGroups(openGroupIds())).toEqual({
      "local:41/source-1": ["local:41/source-1/a"],
    });
  });

  test("move up only past a queued entry", () => {
    downloadQueue$.set({
      k1: entry("k1", 0, "running"),
      k2: entry("k2", 1, "queued"),
      k3: entry("k3", 2, "failed"),
      k4: entry("k4", 3, "queued"),
    });
    expect(canMoveUp("k2")).toBe(false);
    expect(canMoveUp("k4")).toBe(true);
    expect(canMoveUp("k3")).toBe(false);
    expect(canMoveUp("missing")).toBe(false);
  });

  test("track the first queued one as the queue changes", () => {
    downloadQueue$.set({
      k1: entry("k1", 0, "running"),
      k2: entry("k2", 1, "queued"),
      k3: entry("k3", 2, "queued"),
    });
    expect(downloadsView$.firstQueued.get()).toBe("k2");
    downloadQueue$.k2.state.set("failed");
    expect(downloadsView$.firstQueued.get()).toBe("k3");
    expect(canMoveUp("k3")).toBe(false);
    downloadQueue$.k1.assign({ state: "queued", order: 3 });
    expect(canMoveUp("k1")).toBe(true);
    downloadQueue$.set({});
    expect(downloadsView$.firstQueued.get()).toBe("");
  });
});
