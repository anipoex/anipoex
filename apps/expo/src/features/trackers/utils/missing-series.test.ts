import { describe, expect, it } from "bun:test";
import { missingSeries } from "./missing-series";

const on = { status: "PLANNING", updatedAt: 1 };

describe("missingSeries", () => {
  it("lists tracked ids with no cached series, and nothing else", () => {
    const progress = {
      "12": on,
      "mangaupdates:1": on,
      "mangaupdates:2": on,
      "mangaupdates:3": { updatedAt: 1 },
      "mangaupdates:x": on,
      "myanimelist:4": on,
    };
    expect(missingSeries("mangaupdates", progress, { "2": {} })).toEqual(["1"]);
  });
});
