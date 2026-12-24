import { describe, expect, it } from "bun:test";
import { preferredOf, shownTitle } from "./shown-title";

const title = { english: "English", romaji: "Romaji", native: "Native" };

describe("shownTitle", () => {
  it("is the stored title", () => {
    expect(shownTitle({ ...title, userPreferred: "Stored" })).toBe("Stored");
  });

  it("falls back to English, romaji, then native", () => {
    expect(shownTitle({ ...title, userPreferred: " " })).toBe("English");
    expect(shownTitle({ ...title, english: "" })).toBe("Romaji");
    expect(shownTitle({ native: "Native" })).toBe("Native");
    expect(shownTitle({})).toBeUndefined();
  });
});

describe("preferredOf", () => {
  it("names the field the stored title is in, else English", () => {
    const of = (userPreferred?: string) =>
      preferredOf({ ...title, userPreferred });
    expect(of("English")).toBe("english");
    expect(of("Romaji")).toBe("romaji");
    expect(of("Native")).toBe("native");
    expect(of("Other")).toBe("english");
    expect(preferredOf({})).toBe("english");
  });
});
