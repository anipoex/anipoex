import { expect, test } from "bun:test";
import { dropOutcome, failureCounts, retryCheck } from "./utils";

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

test("a retry reads the system again while it reads disconnected", () => {
  expect(retryCheck({ system: false, reachable: false })).toBe("system");
  expect(retryCheck({ system: true, reachable: false })).toBe("anilist");
  expect(retryCheck({ system: true, reachable: true })).toBeUndefined();
});

test("a re-read after the drop grace goes offline only if still disconnected", () => {
  expect(dropOutcome(false, false)).toBe("offline");
  // Disconnected by an earlier read, the block lifted meanwhile: reconnect.
  expect(dropOutcome(true, false)).toBe("apply");
  expect(dropOutcome(null, false)).toBe("apply");
});

test("a re-read the network came back during is ignored", () => {
  expect(dropOutcome(false, true)).toBeUndefined();
  expect(dropOutcome(true, true)).toBeUndefined();
});
