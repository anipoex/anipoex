import { describe, expect, it, mock } from "bun:test";

// The registry requires native assets; the menu only needs a name per icon.
mock.module("@/components/ui/icon", () => ({
  Icons: new Proxy({}, { get: (_, name) => String(name) }),
}));

const { chapterItems, downloadItems } = await import("./download-items");

const actions = {
  download: () => {},
  cancel: () => {},
  retry: () => {},
  pause: () => {},
  resume: () => {},
  remove: () => {},
  removeAll: () => {},
  cancelGroup: () => {},
  cancelAll: () => {},
};
const labels = (state: Parameters<typeof chapterItems>[0]) =>
  chapterItems(state, actions).map((item) => item.label);

describe("chapterItems", () => {
  it("offers what each state can do", () => {
    expect(labels("none")).toEqual(["Download"]);
    expect(labels("queued")).toEqual(["Cancel download"]);
    expect(labels("running")).toEqual(["Pause download", "Cancel download"]);
    expect(labels("paused")).toEqual(["Resume download", "Cancel download"]);
    expect(labels("failed")).toEqual(["Retry download", "Cancel download"]);
    expect(labels("local")).toEqual(["Delete download"]);
    expect(labels("cloud")).toEqual(["Delete download"]);
  });

  it("confirms a delete in the menu's dialog unless the caller does", () => {
    const [confirmed] = chapterItems("local", actions);
    expect(confirmed).toMatchObject({
      destructive: true,
      onPressMode: "dialog",
      dialogConfig: { confirmLabel: "Delete" },
    });
    const [plain] = chapterItems("local", actions, false);
    expect(plain.onPressMode).toBeUndefined();
    expect(plain.onPress).toBe(actions.remove);
  });
});

describe("downloadItems", () => {
  it("adds the queue's cancel rows while the chapter is in it", () => {
    for (const state of ["queued", "running", "paused", "failed"] as const) {
      const items = downloadItems(state, actions);
      const group = items.at(-1);
      expect(group && "items" in group && group.items.length).toBe(2);
    }
    expect(downloadItems("none", actions)).toEqual(
      chapterItems("none", actions),
    );
  });

  it("offers every download's delete beside the chapter's, not as a swipe", () => {
    for (const state of ["local", "cloud"] as const) {
      const [own, all] = downloadItems(state, actions);
      expect(own).toMatchObject({ label: "Delete download" });
      expect(all).toMatchObject({
        label: "Delete all downloads",
        destructive: true,
        dialogConfig: { title: "Delete all of this manga's downloads?" },
      });
      expect(downloadItems(state, actions, false)[1]).toMatchObject({
        onPress: actions.removeAll,
      });
      expect(labels(state)).toEqual(["Delete download"]);
    }
  });

  it("ends with Clear page progress in every state with a saved page", () => {
    const clearPage = () => {};
    for (const state of ["none", "queued", "paused", "local"] as const) {
      const items = downloadItems(state, { ...actions, clearPage });
      expect(items.at(-1)).toMatchObject({
        items: [{ label: "Clear page progress", onPress: clearPage }],
      });
    }
  });
});
