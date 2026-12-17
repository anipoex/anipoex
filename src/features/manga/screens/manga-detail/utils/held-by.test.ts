import { describe, expect, it } from "bun:test";
import { heldBy } from "./held-by";

describe("heldBy", () => {
  it("sends a series a local manga holds to that manga", () => {
    expect(heldBy("mangaupdates:7", { key: "local:1" })).toBe("local:1");
  });

  it("keeps a series' own entry, or one nobody holds, where it is", () => {
    expect(heldBy("mangaupdates:7", { key: "mangaupdates:7" })).toBeUndefined();
    expect(heldBy("mangaupdates:7", undefined)).toBeUndefined();
  });
});
