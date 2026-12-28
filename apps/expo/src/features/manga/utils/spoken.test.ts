import { describe, expect, it } from "bun:test";
import { spoken } from "./spoken";

describe("spoken", () => {
  it("reads every age a source status draws", () => {
    expect(spoken("now")).toBe("just now");
    expect(spoken("1m")).toBe("1 minute ago");
    expect(spoken("45m")).toBe("45 minutes ago");
    expect(spoken("1h")).toBe("1 hour ago");
    expect(spoken("23h")).toBe("23 hours ago");
    expect(spoken("1d")).toBe("1 day ago");
    expect(spoken("12d")).toBe("12 days ago");
  });

  it("reads counts and chapters", () => {
    expect(spoken("+12")).toBe("12 new");
    expect(spoken("+0")).toBe("0 new");
    expect(spoken("-3")).toBe("3 behind");
    expect(spoken("c.12")).toBe("chapter 12");
    expect(spoken("c.189.5")).toBe("chapter 189.5");
    expect(spoken("c.9?")).toBe("chapter 9, numbers in doubt");
  });

  it("leaves words as they are", () => {
    expect(spoken("no match")).toBe("no match");
  });
});
