import { expect, test } from "bun:test";
import type { RowKind } from "@/features/trackers/utils/row-state";
import { logosLabel } from "./label";

const both = (main: RowKind, other: RowKind) =>
  logosLabel(
    [
      { name: "AniList", kind: main },
      { name: "Example", kind: other },
    ],
    false,
  );

test("names the sites, then what is wrong with each", () => {
  expect(logosLabel([{ name: "AniList", kind: "sent" }], false)).toBe(
    "Tracked on AniList",
  );
  const base = "Tracked on AniList and Example";
  expect(both("sent", "linked")).toBe(base);
  expect(both("sent", "waiting")).toBe(`${base}, Example waiting to send`);
  expect(both("sent", "differs")).toBe(`${base}, Example has other values`);
  expect(both("sent", "failed")).toBe(`${base}, not sent to Example`);
  expect(both("sent", "expired")).toBe(`${base}, sign in to Example again`);
  expect(both("sent", "signed-out")).toBe(
    `${base}, not signed in to Example on this device`,
  );
  expect(both("waiting", "waiting")).toBe(`${base}, both waiting to send`);
  expect(both("failed", "waiting")).toBe(
    `${base}, not sent to AniList, Example waiting to send`,
  );
});

test("a manga of the local catalog says so", () => {
  expect(logosLabel([], true)).toBe("Tracked in the local catalog");
  expect(logosLabel([{ name: "Example", kind: "sent" }], true)).toBe(
    "Tracked in the local catalog and on Example",
  );
});
