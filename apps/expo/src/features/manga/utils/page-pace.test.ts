import { describe, expect, it } from "bun:test";
import { PAGE_BUDGET, pace } from "./page-pace";

describe("pace", () => {
  const full = Array.from({ length: PAGE_BUDGET }, (_, i) => i * 1000);

  it("stops a list's own paging after 5 pages in a minute", () => {
    expect(pace(full.slice(1), 10_000, false).go).toBe(true);
    expect(pace(full, 10_000, false)).toEqual({ go: false, stamps: full });
  });

  it("lets a tap through and forgets pages over a minute old", () => {
    expect(pace(full, 10_000, true).go).toBe(true);
    expect(pace(full, 60_500, false)).toEqual({
      go: true,
      stamps: [...full.slice(1), 60_500],
    });
  });
});
