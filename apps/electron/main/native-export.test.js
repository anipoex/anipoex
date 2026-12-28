import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { writeNativeExport } from "./native-export.js";

let dir;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "native-export-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("replaces the copy whole, leaving no temp", () => {
  writeNativeExport(dir, "one");
  writeNativeExport(dir, "two");
  expect(readdirSync(dir)).toEqual(["native-export.json"]);
  expect(readFileSync(path.join(dir, "native-export.json"), "utf8")).toBe(
    "two",
  );
});

test("a failed write keeps the last good file", () => {
  writeNativeExport(dir, "one");
  expect(() => writeNativeExport(dir, undefined)).toThrow();
  expect(readFileSync(path.join(dir, "native-export.json"), "utf8")).toBe(
    "one",
  );
});
