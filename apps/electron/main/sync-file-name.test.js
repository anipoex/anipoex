import { expect, test } from "bun:test";
import { syncFileName } from "../../expo/src/features/sync/utils/sync-file.ts";
import { isSyncFileName } from "./sync-file-name.js";

test("takes the exact name of any device's file", () => {
  expect(isSyncFileName(syncFileName("exclusions", "bmp8il0q"))).toBe(true);
  expect(isSyncFileName(syncFileName("manual-matches", "gwfpb8se"))).toBe(true);
});

test("refuses a cloud client's copies", () => {
  for (const name of [
    "anipoex-exclusions.bmp8il0q-Someone’s MacBook Pro.json",
    "anipoex-manual-matches.gwfpb8se.json 2.json",
    "anipoex-exclusions.bmp8il0q (1).json",
    "../anipoex-exclusions.bmp8il0q.json",
  ])
    expect(isSyncFileName(name)).toBe(false);
});
