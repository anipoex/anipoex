import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { FolderEntry } from "@/utils/saf";

const FILE = "anipoex-x.phone.json";

let entries: FolderEntry[] = [];
let stale: FolderEntry[] = [];
let ids = 0;

/** Like Android's provider: a taken name gets " (1)" before its extension. */
const create = (folder: string, name: string, dir: boolean) => {
  const taken = [...entries, ...stale].some((entry) => entry.name === name);
  const made = {
    uri: `${folder}/${++ids}`,
    name: taken ? name.replace(/(\.\w+)?$/, " (1)$1") : name,
  };
  entries.push({ ...made, dir });
  return made;
};

mock.module("expo-file-system", () => ({ File: class {} }));
mock.module("@/utils/saf", () => ({
  saf: {
    list: async (uri: string) =>
      entries.filter((entry) => entry.uri.startsWith(`${uri}/`)),
    delete: async (uri: string) => {
      entries = entries.filter((entry) => entry.uri !== uri);
    },
    createFolder: async (folder: string, name: string) =>
      create(folder, name, true),
    createFile: async (folder: string, name: string) =>
      create(folder, name, false),
  },
}));

const { createFolderTarget } = await import("./folder-target.android");

const names = () => entries.map((entry) => entry.name);

describe("createFolderTarget on Android", () => {
  beforeEach(() => {
    entries = [];
    stale = [];
  });

  it("replaces its file under the same name", async () => {
    const target = createFolderTarget("tree");
    await target.write({ [FILE]: "one" });
    await target.write({ [FILE]: "two" });
    expect(names()).toEqual(["sync", FILE]);
  });

  it("deletes a renamed copy and fails, then lands on the retry", async () => {
    const target = createFolderTarget("tree");
    stale = [{ uri: "gone", name: FILE, dir: false }];
    await expect(target.write({ [FILE]: "one" })).rejects.toThrow("(1)");
    expect(names()).toEqual(["sync"]);

    stale = [];
    await target.write({ [FILE]: "one" });
    expect(names()).toEqual(["sync", FILE]);
  });

  it("leaves no renamed sync folder behind", async () => {
    stale = [{ uri: "gone", name: "sync", dir: true }];
    const target = createFolderTarget("tree");
    await expect(target.write({ [FILE]: "one" })).rejects.toThrow("(1)");
    expect(names()).toEqual([]);
  });
});
