import { expect, test } from "bun:test";
import { staleSections } from "./stale-sections";

const HOUR = 3_600_000;
const now = 100 * HOUR;
const all = () => true;
const fetched = (fetchedAt: object) => ({ fetchedAt, failedAt: {} });

test("fetches a section the cache lacks, however recent", () => {
  expect(
    staleSections(["trending"], fetched({ trending: now }), now, () => false),
  ).toEqual(["trending"]);
});

test("refreshes the catalog after 12 hours, the viewer's feeds after 10 minutes", () => {
  const times = fetched({
    trending: now - 11 * HOUR,
    planning: now - 11 * 60_000,
  });
  expect(staleSections(["trending", "planning"], times, now, all)).toEqual([
    "planning",
  ]);
  expect(
    staleSections(
      ["trending"],
      fetched({ trending: now - 13 * HOUR }),
      now,
      all,
    ),
  ).toEqual(["trending"]);
});

test("refetches when the clock moved back past the fetch", () => {
  expect(
    staleSections(["trending"], fetched({ trending: now + HOUR }), now, all),
  ).toEqual(["trending"]);
});

test("waits a minute before asking again for a section that failed", () => {
  const times = (failedAt: number) => ({
    fetchedAt: {},
    failedAt: { trending: failedAt },
  });
  expect(staleSections(["trending"], times(now - 30_000), now, all)).toEqual(
    [],
  );
  expect(staleSections(["trending"], times(now - 61_000), now, all)).toEqual([
    "trending",
  ]);
});

test("keeps the order given and never asks for the device's own sections", () => {
  expect(
    staleSections(
      ["new", "continue", "trending", "because"],
      fetched({}),
      now,
      () => false,
    ),
  ).toEqual(["new", "trending"]);
});
