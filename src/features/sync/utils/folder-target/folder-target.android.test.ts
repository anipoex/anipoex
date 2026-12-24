import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { FolderEntry } from "@/utils/saf";

const FILE = "anipoex-x.phone.json";

let entries: FolderEntry[] = [];
let stale: FolderEntry[] = [];
let ids = 0;
let locked = (_uri: string) => false;
let onDelete = () => {};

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
      if (locked(uri)) throw new Error("Can't delete");
      entries = entries.filter(
        (entry) => entry.uri !== uri && !entry.uri.startsWith(`${uri}/`),
      );
      onDelete();
    },
    createFolder: async (folder: string, name: string) =>
      create(folder, name, true),
    createFile: async (folder: string, name: string) =>
      create(folder, name, false),
  },
}));

const { createFolderTarget } = await import("./folder-target.android");

/** Puts files in a folder of the tree, as an earlier build left them. */
const put = (folder: string, ...files: string[]) => {
  const uri = `tree/${++ids}`;
  entries.push({ uri, name: folder, dir: true });
  for (const name of files)
    entries.push({ uri: `${uri}/${++ids}`, name, dir: false });
};

const names = () => entries.map((entry) => entry.name);

describe("createFolderTarget on Android", () => {
  beforeEach(() => {
    entries = [];
    stale = [];
    locked = () => false;
    onDelete = () => {};
  });

  it("replaces its file under the same name", async () => {
    const target = createFolderTarget("tree", "phone");
    await target.write({ [FILE]: "one" });
    await target.write({ [FILE]: "two" });
    expect(names()).toEqual(["sync", FILE]);
  });

  it("deletes a renamed copy and fails, then lands on the retry", async () => {
    const target = createFolderTarget("tree", "phone");
    stale = [{ uri: "gone", name: FILE, dir: false }];
    await expect(target.write({ [FILE]: "one" })).rejects.toThrow("(1)");
    expect(names()).toEqual(["sync"]);

    stale = [];
    await target.write({ [FILE]: "one" });
    expect(names()).toEqual(["sync", FILE]);
  });

  it("leaves no renamed sync folder behind", async () => {
    stale = [{ uri: "gone", name: "sync", dir: true }];
    const target = createFolderTarget("tree", "phone");
    await expect(target.write({ [FILE]: "one" })).rejects.toThrow("(1)");
    expect(names()).toEqual([]);
  });

  it("removes its own copies and lists only exact names", async () => {
    const others = [
      "anipoex-x.phone2.json",
      "anipoex-x.phone2 (1).json",
      "anipoex-x.myphone (1).json",
      "notes.phone (1).json",
      "anipoex-x.phone (old).json",
      "anipoex-x.phone-Someone’s MacBook Pro.json",
      "anipoex-x.phone.json 2.json",
    ];
    put("sync", FILE, "anipoex-x.phone (1).json", "anipoex-x.phone (12).json");
    for (const name of others)
      entries.push({ uri: `${entries[0].uri}/${++ids}`, name, dir: false });

    const target = createFolderTarget("tree", "phone");
    expect(await target.list()).toEqual([FILE, "anipoex-x.phone2.json"]);
    expect(names()).toEqual(["sync", FILE, ...others]);
  });

  it("ignores a copy it can't delete and removes the rest", async () => {
    put("sync", FILE, "anipoex-x.phone (1).json", "anipoex-x.phone (2).json");
    put("sync (1)", FILE);
    const stuck = entries[2].uri;
    locked = (uri) => uri === stuck;
    const target = createFolderTarget("tree", "phone");
    expect(await target.list()).toEqual([FILE]);
    expect(names()).toEqual(["sync", FILE, "anipoex-x.phone (1).json"]);
  });

  it("keeps a copy, unread, until the real file is back", async () => {
    put("sync", "anipoex-x.phone (1).json");
    const target = createFolderTarget("tree", "phone");
    expect(await target.list()).toEqual([]);
    expect(names()).toEqual(["sync", "anipoex-x.phone (1).json"]);

    await target.write({ [FILE]: "one" });
    await target.list();
    expect(names()).toEqual(["sync", FILE]);
  });

  it("removes a copied sync folder that holds only its files", async () => {
    put("sync", FILE);
    put("sync (1)", FILE, "anipoex-x.phone (1).json");
    await createFolderTarget("tree", "phone").list();
    expect(names()).toEqual(["sync", FILE]);
  });

  it("keeps a copied folder that gets a file during the cleanup", async () => {
    put("sync", FILE);
    put("sync (1)", FILE);
    const late = {
      uri: `${entries[2].uri}/late`,
      name: "anipoex-x.phone2.json",
      dir: false,
    };
    onDelete = () => {
      onDelete = () => {};
      entries.push(late);
    };
    await createFolderTarget("tree", "phone").list();
    expect(names()).toEqual(["sync", FILE, "sync (1)", late.name]);
  });

  it("takes only its files out of a copied folder others use", async () => {
    put("sync", FILE);
    put("sync (1)", FILE, "anipoex-x.phone2.json");
    put("sync (2)");
    put("sync (old)", FILE);
    await createFolderTarget("tree", "phone").list();
    expect(names()).toEqual([
      "sync",
      FILE,
      "sync (1)",
      "anipoex-x.phone2.json",
      "sync (2)",
      "sync (old)",
      FILE,
    ]);
  });
});
