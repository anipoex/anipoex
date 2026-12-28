import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { mockReactNative } from "@/utils/react-native.mock";

mock.module("react-native", () => mockReactNative({}));
mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));

const { localCatalog$, resetLocalCatalog, setLocalDocs } = await import(
  "@/features/local-catalog/state/local-catalog"
);
const { trackerLinks$ } = await import("./tracker-links");
const { linkOf, moveLinks, setLink } = await import("./links");

const row = { id: 7, title: { userPreferred: "Example" }, updatedAt: 1 };

beforeEach(() => {
  trackerLinks$.set({});
  setLocalDocs({
    catalog: { updatedAt: 0, manga: [row], anime: [] },
    progress: {
      version: 1,
      updatedAt: 0,
      manga: {
        "7": { updatedAt: 1, status: "CURRENT", trackers: { anilist: "5" } },
      },
      anime: {},
    },
  });
});
afterAll(() => {
  trackerLinks$.set({});
  resetLocalCatalog();
});

const docs = () => localCatalog$.docs.peek();

describe("linkOf", () => {
  it("reads an AniList manga's link from its own table", () => {
    expect(linkOf("30002", "mangaupdates")).toBeUndefined();
    setLink("30002", "mangaupdates", "9");
    expect(linkOf("30002", "mangaupdates")).toBe("9");
    setLink("30002", "mangaupdates", null);
    expect(linkOf("30002", "mangaupdates")).toBeUndefined();
  });

  it("keeps a local manga's link on its row, its progress untouched", () => {
    const before = docs()?.progress;
    setLink("local:7", "mangaupdates", "9");
    expect(linkOf("local:7", "mangaupdates")).toBe("9");
    expect(docs()?.progress).toBe(before);
    expect(docs()?.catalog.manga[0]?.updatedAt).toBeGreaterThan(1);
    setLink("local:7", "mangaupdates", null);
    expect(linkOf("local:7", "mangaupdates")).toBeUndefined();
    expect(linkOf("local:7", "anilist")).toBe("5");
  });

  it("changes and drops a match confirmed when it was added", () => {
    const current = docs();
    if (!current) throw new Error("No docs");
    const entry = {
      updatedAt: 1,
      progress: 3,
      trackers: { mangaupdates: "4" },
    };
    setLocalDocs({
      ...current,
      progress: { ...current.progress, manga: { "7": entry } },
    });
    expect(linkOf("local:7", "mangaupdates")).toBe("4");
    setLink("local:7", "mangaupdates", "9");
    expect(linkOf("local:7", "mangaupdates")).toBe("9");
    setLink("local:7", "mangaupdates", null);
    expect(linkOf("local:7", "mangaupdates")).toBeUndefined();
    expect(docs()?.progress.manga["7"]).toMatchObject({ progress: 3 });
  });

  it("unlinks a series the catalog row names", () => {
    const current = docs();
    if (!current) throw new Error("No docs");
    setLocalDocs({
      ...current,
      catalog: {
        ...current.catalog,
        manga: [{ ...row, trackers: { mangaupdates: "9", other: "1" } }],
      },
    });
    expect(linkOf("local:7", "mangaupdates")).toBe("9");
    setLink("local:7", "mangaupdates", null);
    expect(linkOf("local:7", "mangaupdates")).toBeUndefined();
    expect(docs()?.catalog.manga[0]).toMatchObject({
      trackers: { other: "1" },
    });
  });

  it("is the id itself for a manga tracked from the site", () => {
    expect(linkOf("mangaupdates:9", "mangaupdates")).toBe("9");
    expect(() => setLink("mangaupdates:9", "mangaupdates", null)).toThrow();
  });
});

describe("moveLinks", () => {
  const forget = () => resetLocalCatalog();

  it("links the AniList entry a manga moved to", () => {
    moveLinks({ from: "mangaupdates:9", to: "30002" }, forget);
    expect(linkOf("30002", "mangaupdates")).toBe("9");
  });

  it("reads a local manga's link before the move takes it", () => {
    setLink("local:7", "mangaupdates", "8");
    moveLinks({ from: "local:7", to: "30002" }, forget);
    expect(linkOf("30002", "mangaupdates")).toBe("8");
  });

  it("keeps the link the target has", () => {
    setLink("30002", "mangaupdates", "1");
    moveLinks({ from: "mangaupdates:9", to: "30002" }, forget);
    expect(linkOf("30002", "mangaupdates")).toBe("1");
  });
});
