import { describe, expect, it } from "bun:test";
import { announcement } from "./error-announcement";

const state = (error: boolean, retrying = false, filled = false) => ({
  error,
  retrying,
  filled,
});

describe("announcement", () => {
  it("speaks as the error appears and when a retry fails", () => {
    expect(announcement(state(false), state(true)).say).toBe("error");
    expect(announcement(state(true, true), state(true)).say).toBe("error");
  });

  it("says Home loaded when a retry clears the error and the sections fill", () => {
    expect(announcement(state(true, true), state(false, false, true))).toEqual({
      say: "loaded",
    });
  });

  it("waits for the sections after a retry loads the missing viewer", () => {
    const cleared = announcement(state(true, true), state(false));
    expect(cleared).toEqual({ say: "loading", waiting: true });
    const prev = { ...state(false), waiting: true };
    expect(announcement(prev, state(false))).toEqual({ waiting: true });
    expect(announcement(prev, state(false, false, true)).say).toBe("loaded");
    expect(announcement(prev, state(true)).say).toBe("error");
  });

  it("stays quiet while the error is up, as a retry starts, or with no retry", () => {
    expect(announcement(state(true), state(true))).toEqual({});
    expect(announcement(state(true), state(true, true))).toEqual({});
    expect(announcement(state(true), state(false, false, true))).toEqual({});
    expect(announcement(state(false), state(false, false, true))).toEqual({});
  });
});
