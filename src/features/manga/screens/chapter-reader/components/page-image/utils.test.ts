import { describe, expect, test } from "bun:test";
import { retryOutcome, retryView } from "./utils";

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
    expect(
      settle([
        { ...idle, reloading: true, failed: true },
        // The row still holds the old page a render after the reload.
        { ...idle, stale: true, failed: true },
        { ...idle, wasFailed: true },
        { ...idle, failed: true },
      ]),
    ).toEqual(["failed", 3]);
  });

  test("is loaded only once the new image draws", () => {
    expect(
      settle([
        { ...idle, reloading: true, failed: true },
        { ...idle, wasFailed: true },
        idle,
      ]),
    ).toEqual(["loaded", 2]);
  });
});

test("a failed page that wasn't retried stays silent", () => {
  const state = { ...idle, wasFailed: true };
  expect(retryView(state)).toEqual({ busy: true, showFailed: true });
  expect(retryOutcome(false, false, true)).toBeUndefined();
});
