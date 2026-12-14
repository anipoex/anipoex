import { describe, expect, test } from "bun:test";
import { loadedNews, mayTakeFocus, retryOutcome, retryView } from "./utils";

const idle = {
  reloading: false,
  stale: false,
  failed: false,
  wasFailed: false,
};

/** Replays a tapped Retry's states: its first outcome, and the step it came at. */
function settle(states: (typeof idle)[]) {
  for (const [step, state] of states.entries()) {
    const { busy } = retryView(state);
    const outcome = retryOutcome(true, busy, state.failed);
    if (outcome) return [outcome, step] as const;
  }
}

describe("a tapped Retry", () => {
  test("fails when the reload brings no new pages", () => {
    expect(
      settle([
        { ...idle, reloading: true, failed: true },
        { ...idle, failed: true },
      ]),
    ).toEqual(["failed", 1]);
  });

  test("waits for the new image, then fails when it does", () => {
    const states = [
      { ...idle, reloading: true, failed: true },
      // The row still holds the old page a render after the reload.
      { ...idle, stale: true, failed: true },
      { ...idle, wasFailed: true },
      { ...idle, failed: true },
    ];
    expect(settle(states)).toEqual(["failed", 3]);
    // The old page's image never loads under the busy view: it'd never report.
    expect(states.map((s) => retryView(s).loading)).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  test("is loaded only once the new image draws", () => {
    const states = [
      { ...idle, reloading: true, failed: true },
      { ...idle, wasFailed: true },
      idle,
    ];
    expect(settle(states)).toEqual(["loaded", 2]);
    expect(states.map((s) => retryView(s).loading)).toEqual([
      false,
      true,
      false,
    ]);
  });
});

test("a failed page that wasn't retried stays silent", () => {
  const state = { ...idle, wasFailed: true };
  expect(retryView(state)).toEqual({
    busy: true,
    showFailed: true,
    loading: true,
  });
  expect(retryOutcome(false, false, true)).toBeUndefined();
});

test("a page loaded within 5 s of its Retry takes focus, and only says Loaded", () => {
  expect(mayTakeFocus(5000)).toBe(true);
  expect(mayTakeFocus(5001)).toBe(false);
  expect(loadedNews(8, true)).toBe("Loaded");
  expect(loadedNews(8, false)).toBe("Page 8 loaded");
});
