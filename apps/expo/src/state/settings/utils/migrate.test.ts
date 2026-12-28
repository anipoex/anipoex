import { describe, expect, test } from "bun:test";
import { observable } from "@legendapp/state";
import type { Repo } from "@/features/extensions/utils/repo";
import {
  PRESETS,
  SECTION_IDS,
  type SectionId,
} from "@/features/home/constants";
import { withPreset } from "@/features/home/utils/home-layout";
import { migrateLegacy, moveLegacyIn, normalizeSettings } from "./migrate";

const REPO: Repo = {
  baseUrl: "https://repo",
  name: "Repo",
  signingKey: "k",
  indexUrl: "https://repo/index.pb",
  legacy: false,
};

test("migrateLegacy maps every legacy table", () => {
  const home = withPreset("discover");
  const tables: Record<string, unknown> = {
    theme: { family: "moon", preference: "dark", mode: "dark" },
    "home-layout": home,
    "manga-list-view": { density: "compact", title: "below" },
    "extension-repos": [REPO],
  };

  expect(migrateLegacy((table) => tables[table])).toEqual({
    theme: { family: "moon", preference: "dark" },
    home,
    mangaList: { density: "compact", title: "below" },
    extensions: { repos: [REPO] },
  } as never);
});

test("migrateLegacy skips missing tables", () => {
  expect(migrateLegacy(() => undefined)).toEqual({});
});

test("normalizeSettings fills defaults", () => {
  const settings = normalizeSettings(undefined);

  expect(settings.version).toBe(0);
  expect(settings.sources).toEqual({
    autoPick: true,
    languages: [],
    slowSkip: 60,
  });
  expect(settings.home).toEqual(withPreset("balanced"));
  expect(settings.device).toEqual({});
});

test("normalizeSettings keeps the manga list options per device", () => {
  const { device } = normalizeSettings({
    device: { mangaList: { sort: { by: "unread" } } },
  });
  expect(device.mangaList).toEqual({
    filters: {
      unread: "any",
      started: "any",
      downloaded: "any",
      completed: "any",
    },
    sort: { by: "unread", ascending: false },
  });
  expect(normalizeSettings({ device: { mangaList: 3 } }).device).toEqual({});
});

test("normalizeSettings keeps valid download settings", () => {
  const { device } = normalizeSettings({
    device: { downloadsIn: "folder", downloadsFolder: "/d" },
  });
  expect(device).toEqual({ downloadsIn: "folder", downloadsFolder: "/d" });

  const dropped = normalizeSettings({
    device: { downloadsIn: "cloud", downloadsFolder: 3 },
  });
  expect(dropped.device).toEqual({});
});

test("normalizeSettings runs a stored layout through normalizeLayout", () => {
  const home = withPreset("balanced");
  const settings = normalizeSettings({
    home: { ...home, order: ["gone", ...home.order] },
  });

  expect(settings.home.order).not.toContain("gone" as never);
  expect(settings.home.order).toEqual(home.order);
});

test("moveLegacyIn moves the old tables in once and deletes them", () => {
  const settings$ = observable(normalizeSettings(undefined));
  const deleted: string[] = [];
  const open = (name: string) => ({
    value:
      name === "theme" ? { family: "moon", preference: "dark" } : undefined,
    delete: () => deleted.push(name),
  });

  moveLegacyIn(settings$, open);
  expect(settings$.theme.peek()).toEqual({
    family: "moon",
    preference: "dark",
  });
  expect(settings$.version.peek()).toBe(1);
  expect(deleted).toHaveLength(4);

  settings$.theme.family.set("grass");
  moveLegacyIn(settings$, open);
  expect(settings$.theme.family.peek()).toBe("grass");
  expect(deleted).toHaveLength(4);
});

test("normalizeSettings refreshes the list on open every 15 minutes by default", () => {
  expect(normalizeSettings(undefined).mangaList.refresh).toEqual({
    onOpen: true,
    minutes: 15,
  });
});

test("normalizeSettings keeps a stored list refresh and drops a bad one", () => {
  const stored = normalizeSettings({
    mangaList: { refresh: { onOpen: false, minutes: 60 } },
    device: { listRefreshedAt: 1000 },
  });
  expect(stored.mangaList.refresh).toEqual({ onOpen: false, minutes: 60 });
  expect(stored.device.listRefreshedAt).toBe(1000);

  const bad = normalizeSettings({
    mangaList: { refresh: { onOpen: "yes", minutes: -5 } },
    device: { listRefreshedAt: "now" },
  });
  expect(bad.mangaList.refresh).toEqual({ onOpen: true, minutes: 15 });
  expect(bad.device.listRefreshedAt).toBeUndefined();
});

test("normalizeSettings keeps the update check and drops a bad one", () => {
  const stored = normalizeSettings({
    device: { updateCheck: false, updateCheckedAt: 1000 },
  });
  expect(stored.device).toEqual({ updateCheck: false, updateCheckedAt: 1000 });

  const bad = normalizeSettings({
    device: { updateCheck: "no", updateCheckedAt: "today" },
  });
  expect(bad.device).toEqual({});
});

test("normalizeSettings keeps new chapter notifications off and drops a bad value", () => {
  expect(
    normalizeSettings({ device: { newChapterNotifications: false } }).device,
  ).toEqual({ newChapterNotifications: false });
  expect(
    normalizeSettings({ device: { newChapterNotifications: "no" } }).device,
  ).toEqual({});
});

test("normalizeSettings keeps a catalog gist or its turning off, and drops a bad value", () => {
  const gist = (gistId: unknown) =>
    normalizeSettings({ localCatalog: { gistId } }).localCatalog;
  expect(gist("abc")).toEqual({ gistId: "abc" });
  expect(gist(null)).toEqual({ gistId: null });
  expect(gist(7)).toEqual({});
});

describe("Your reading on an older layout", () => {
  // As a build before "Your reading" saved a preset
  const before = (preset: "balanced" | "personal") => {
    const on = PRESETS[preset].filter((id) => id !== "reading");
    const order = [
      ...on,
      ...SECTION_IDS.filter((id) => id !== "reading" && !on.includes(id)),
    ];
    return { preset, order, on };
  };

  test("goes into an untouched Balanced or Personal, in its place", () => {
    for (const preset of ["balanced", "personal"] as const) {
      const { home } = normalizeSettings({ home: before(preset) });
      expect(home).toEqual(withPreset(preset));
      expect(home.on[2]).toBe("reading");
    }
  });

  test("stays hidden at the end of an edited layout, named custom", () => {
    const edited = before("balanced");
    edited.on = edited.on.filter((id) => id !== "new");
    const { home } = normalizeSettings({ home: edited });
    expect(home.on).not.toContain("reading");
    expect(home.order.at(-1)).toBe("reading");
    expect(home.preset).toBe("custom");
  });

  test("is added once: off later, or synced from an older build, it stays off", () => {
    const device = { homeReadingAdded: true, homeSeasonsAdded: true };
    const { home } = normalizeSettings({ home: before("personal"), device });
    expect(home.on).not.toContain("reading");
    expect(home.preset).toBe("custom");
    expect(normalizeSettings({ device }).device).toEqual(device);
  });
});

describe("New seasons on an older layout", () => {
  // As a build with "Your reading" but before "New seasons" saved a preset
  const before = (preset: "balanced" | "personal") => {
    const on = PRESETS[preset].filter((id) => id !== "seasons");
    const order = [
      ...on,
      ...SECTION_IDS.filter((id) => id !== "seasons" && !on.includes(id)),
    ];
    return { preset, order, on };
  };
  const device = { homeReadingAdded: true };

  test("goes after Continue reading in an untouched Balanced or Personal", () => {
    for (const preset of ["balanced", "personal"] as const) {
      const { home } = normalizeSettings({ home: before(preset), device });
      expect(home).toEqual(withPreset(preset));
      expect(home.on.slice(0, 2)).toEqual(["continue", "seasons"]);
    }
  });

  test("comes with Your reading into a Balanced or Personal older than both", () => {
    for (const preset of ["balanced", "personal"] as const) {
      const on: SectionId[] = PRESETS[preset].filter(
        (id) => id !== "seasons" && id !== "reading",
      );
      const order = [...on, ...SECTION_IDS.filter((id) => !on.includes(id))];
      const { home } = normalizeSettings({
        home: { preset, order, on },
        device,
      });
      expect(home).toEqual(withPreset(preset));
    }
  });

  test("stays off in Discover and in an edited layout", () => {
    const discover = normalizeSettings({
      home: withPreset("discover"),
      device,
    });
    expect(discover.home).toEqual(withPreset("discover"));
    const edited = before("balanced");
    edited.on = edited.on.filter((id) => id !== "new");
    const { home } = normalizeSettings({ home: edited, device });
    expect(home.on).not.toContain("seasons");
    expect(home.preset).toBe("custom");
  });

  test("is added once", () => {
    const { home } = normalizeSettings({
      home: before("balanced"),
      device: { ...device, homeSeasonsAdded: true },
    });
    expect(home.on).not.toContain("seasons");
  });
});
