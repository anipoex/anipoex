import { describe, expect, it } from "bun:test";
import { SPOILER, visibleSpans } from "./spans";

describe("visibleSpans", () => {
  it("folds a hidden spoiler run into one marker", () => {
    const spans = [
      { text: "It was " },
      { text: "the ", spoiler: true },
      { text: "sister", spoiler: true, bold: true },
      { text: " all along" },
    ];
    expect(visibleSpans(spans, false).map((s) => s.text)).toEqual([
      "It was ",
      SPOILER,
      " all along",
    ]);
    expect(visibleSpans(spans, true)).toBe(spans);
  });
});
