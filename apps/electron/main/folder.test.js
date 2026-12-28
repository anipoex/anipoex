import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Electron's package is only its binary's path outside Electron.
mock.module("electron", () => ({ app: {}, net: {}, dialog: {} }));
const { writeFiles } = await import("./folder.js");

const NAME = "anipoex-probes.abc.json";
let dir;

beforeEach(async () => {
  dir = path.join(await mkdtemp(path.join(tmpdir(), "folder-")), "sync");
});

afterEach(async () => {
  await rm(path.dirname(dir), { recursive: true, force: true });
});

test("overlapping writes of one file all land, leaving no temp", async () => {
  await Promise.all(
    Array.from({ length: 20 }, (_, i) => writeFiles(dir, { [NAME]: `v${i}` })),
  );
  expect(await readdir(dir)).toEqual([NAME]);
  expect(await readFile(path.join(dir, NAME), "utf8")).toMatch(/^v\d+$/);
});

test("a failed rename removes its temp", async () => {
  // A folder where the file goes makes the rename fail.
  await writeFiles(dir, {});
  await Bun.write(path.join(dir, NAME, "x"), "");
  await expect(writeFiles(dir, { [NAME]: "text" })).rejects.toThrow();
  expect(await readdir(dir)).toEqual([NAME]);
});

test("refuses a name that isn't a sync file", async () => {
  await expect(writeFiles(dir, { "../x.json": "text" })).rejects.toThrow(
    "Not a sync file",
  );
});
