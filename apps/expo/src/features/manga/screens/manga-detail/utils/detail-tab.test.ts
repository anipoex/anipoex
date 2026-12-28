import { describe, expect, test } from "bun:test";
import { DETAIL_TABS, tabLabels, tabParams, toTab } from "./detail-tab";

describe("detail tab param", () => {
  test("only a tab's own key opens it", () => {
    expect(toTab("discussions")).toBe("discussions");
    expect(toTab("reviews")).toBe("reviews");
    expect(toTab(undefined)).toBe("chapters");
    expect(toTab("chapters")).toBe("chapters");
    expect(toTab("other")).toBe("chapters");
    expect(toTab(["discussions", "x"])).toBe("chapters");
  });

  test("Chapters drops the param, the others set it", () => {
    expect(tabParams("chapters")).toEqual({ tab: undefined });
    expect(tabParams("discussions")).toEqual({ tab: "discussions" });
    expect(tabParams("reviews")).toEqual({ tab: "reviews" });
  });

  test("every tab survives the round trip through the URL", () => {
    for (const { key } of DETAIL_TABS)
      expect(toTab(tabParams(key).tab)).toBe(key);
  });

  test("the switch counts chapters once there are some", () => {
    expect(tabLabels(120)).toEqual([
      "Chapters (120)",
      "Discussions",
      "Reviews",
    ]);
    expect(tabLabels(0)).toEqual(["Chapters", "Discussions", "Reviews"]);
  });
});
