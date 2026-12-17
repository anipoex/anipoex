import { describe, expect, mock, test } from "bun:test";
import type { MenuAction, MenuItem } from "@/components/ui/menu";
import type { MangaKey } from "@/features/manga/utils/manga-key";

// The registry requires native assets; the menu only needs a name per icon.
mock.module("@/components/ui/icon", () => ({
  Icons: new Proxy({}, { get: (_, name) => String(name) }),
}));
mock.module("./actions", () => ({
  cancelAllDownloads() {},
  cancelDownload() {},
  cancelGroupDownloads() {},
  moveDownloadUp() {},
  pauseDownload() {},
  removeFromQueue() {},
  resumeDownload() {},
  retryDownload() {},
  retrySkipped() {},
  scanNext() {},
  stopManga() {},
  stopSource() {},
}));
const {
  downloadGroupMenu,
  downloadRowMenu,
  queuedMenu,
  runningMenu,
  skippedMenu,
  sourceMenu,
} = await import("./row-menu");

const labels = (items: MenuItem[]) =>
  items.map((i) => ("label" in i ? i.label : ""));
const destructive = (items: MenuItem[]) =>
  labels(items.filter((i) => (i as MenuAction).destructive));
const open = () => {};

describe("row menus", () => {
  test("a running manga's", () => {
    const items = runningMenu("1", { expanded: false, open });
    expect(labels(items)).toEqual([
      "Open manga",
      "Show sources",
      "Stop this manga",
    ]);
    expect(destructive(items)).toEqual(["Stop this manga"]);
    expect(labels(runningMenu("1", { expanded: true, open }))[1]).toBe(
      "Hide sources",
    );
  });

  test("a download group's", () => {
    const group = {
      mangaKey: "1" as MangaKey,
      sourceId: "source-1",
      id: "1/source-1",
    };
    const items = downloadGroupMenu(group, { expanded: false, open });
    expect(labels(items)).toEqual(["Open manga", "Show chapters", ""]);
    const cancel = items[2];
    expect("items" in cancel && labels(cancel.items)).toEqual([
      "Cancel this manga's downloads",
      "Cancel all downloads",
    ]);
    expect(labels(downloadGroupMenu(group, { expanded: true, open }))[1]).toBe(
      "Hide chapters",
    );
  });

  test("a queued manga's", () => {
    const items = queuedMenu("7", open);
    expect(labels(items)).toEqual([
      "Scan next",
      "Open manga",
      "Remove from queue",
    ]);
    expect(destructive(items)).toEqual(["Remove from queue"]);
  });

  test("a source's and a skipped source's", () => {
    expect(labels(sourceMenu("local:a", "source-1"))).toEqual([
      "Stop this source",
    ]);
    expect(destructive(sourceMenu("local:a", "source-1"))).toEqual([
      "Stop this source",
    ]);
    expect(labels(skippedMenu("source-1"))).toEqual(["Retry"]);
  });
});

describe("a download's menu", () => {
  test("queued: Move up only with a queued one before it", () => {
    const items = downloadRowMenu("k", { state: "queued", canMoveUp: true });
    expect(labels(items)).toEqual(["Move up", "Cancel"]);
    expect(destructive(items)).toEqual(["Cancel"]);
    expect(
      labels(downloadRowMenu("k", { state: "queued", canMoveUp: false })),
    ).toEqual(["Cancel"]);
  });

  test("running: Pause, Cancel; paused: Resume, Cancel", () => {
    expect(
      labels(downloadRowMenu("k", { state: "running", canMoveUp: true })),
    ).toEqual(["Pause", "Cancel"]);
    expect(
      labels(downloadRowMenu("k", { state: "paused", canMoveUp: true })),
    ).toEqual(["Resume", "Cancel"]);
  });

  test("failed: Retry, Cancel", () => {
    expect(
      labels(downloadRowMenu("k", { state: "failed", canMoveUp: true })),
    ).toEqual(["Retry", "Cancel"]);
  });
});
