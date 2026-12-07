import { describe, expect, test } from "bun:test";
import { DETAIL_TABS, tabLabels, tabParams, toTab } from "./detail-tab";

describe("detail tab param", () => {
  test("only community opens Community", () => {
    expect(toTab("community")).toBe("community");
    expect(toTab(undefined)).toBe("chapters");
    expect(toTab("chapters")).toBe("chapters");
    expect(toTab("other")).toBe("chapters");
    expect(toTab(["community", "x"])).toBe("chapters");
  });

  test("Chapters drops the param, Community sets it", () => {
    expect(tabParams("chapters")).toEqual({ tab: undefined });
    expect(tabParams("community")).toEqual({ tab: "community" });
  });

  test("every tab survives the round trip through the URL", () => {
    for (const { key } of DETAIL_TABS)
      expect(toTab(tabParams(key).tab)).toBe(key);
  });

  test("the switch counts chapters once there are some", () => {
    expect(tabLabels(120)).toEqual(["Chapters (120)", "Community"]);
    expect(tabLabels(0)).toEqual(["Chapters", "Community"]);
  });
});
