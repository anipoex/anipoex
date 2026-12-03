import { describe, expect, it } from "bun:test";
import { shouldAnnounce } from "./error-announcement";

const state = (error: boolean, retrying = false) => ({ error, retrying });

describe("shouldAnnounce", () => {
  it("speaks as the error appears and when a retry fails", () => {
    expect(shouldAnnounce(state(false), state(true))).toBe(true);
    expect(shouldAnnounce(state(true, true), state(true))).toBe(true);
  });

  it("stays quiet while the error is up, as a retry starts or succeeds", () => {
    expect(shouldAnnounce(state(true), state(true))).toBe(false);
    expect(shouldAnnounce(state(true), state(true, true))).toBe(false);
    expect(shouldAnnounce(state(true, true), state(false))).toBe(false);
  });
});
