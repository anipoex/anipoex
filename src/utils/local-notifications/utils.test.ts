import { describe, expect, test } from "bun:test";
import { focusedRoutes, linkHref, routePath } from "./utils";

describe("focusedRoutes", () => {
  test("walks the focused branch and drops preloaded screens", () => {
    const sheet = { name: "manga/[id]/sources", params: { id: "1" } };
    const stack = {
      index: 2,
      routes: [
        { name: "index" },
        { name: "manga/[id]/index" },
        sheet,
        { name: "preloaded" },
      ],
    };
    const root = {
      index: 1,
      routes: [{ name: "other" }, { name: "(tabs)", state: stack }],
    };
    expect(focusedRoutes(root).map((r) => r.name)).toEqual([
      "index",
      "manga/[id]/index",
      "manga/[id]/sources",
    ]);
  });
});

describe("routePath", () => {
  test("fills the params and drops index", () => {
    expect(
      routePath({ name: "manga/[id]/index", params: { id: "151460" } }),
    ).toBe("/manga/151460");
  });

  test("keeps a static route and ignores query params", () => {
    expect(routePath({ name: "activity", params: { filter: "scans" } })).toBe(
      "/activity",
    );
  });

  test("a root index is the root", () => {
    expect(routePath({ name: "index" })).toBe("/");
  });
});

describe("linkHref", () => {
  test("drops the scheme and moves Activity's old path", () => {
    expect(linkHref("anipoex://manga/1")).toBe("/manga/1");
    expect(linkHref("anipoex://settings/activity?filter=send")).toBe(
      "/activity?filter=send",
    );
    expect(linkHref("anipoex://settings/activity-log")).toBe(
      "/settings/activity-log",
    );
  });
});
