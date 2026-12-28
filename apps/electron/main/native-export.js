import { renameSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Synchronous, so a quit right after can't cut it. */
export function writeNativeExport(dir, text) {
  if (typeof text !== "string") throw new Error("Not a copy");
  const next = path.join(dir, "native-export.next.json");
  writeFileSync(next, text);
  renameSync(next, path.join(dir, "native-export.json"));
}
