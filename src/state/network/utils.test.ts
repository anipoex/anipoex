import { expect, test } from "bun:test";
import { failureCounts } from "./utils";

test("a failure on screen counts everywhere", () => {
  expect(failureCounts("android", "active")).toBe(true);
  expect(failureCounts("ios", "active")).toBe(true);
  expect(failureCounts("web", "active")).toBe(true);
});

test("off screen on Android and iOS it doesn't", () => {
  expect(failureCounts("android", "background")).toBe(false);
  expect(failureCounts("ios", "background")).toBe(false);
  expect(failureCounts("ios", "inactive")).toBe(false);
});

test("a hidden web page still counts it", () => {
  expect(failureCounts("web", "background")).toBe(true);
});
