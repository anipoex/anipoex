import { describe, expect, test } from "bun:test";
import { focusedRoutes, linkHref, routePath } from "./utils";

describe("focusedRoutes", () => {
  test("walks the focused branch and drops preloaded screens", () => {
    const sheet = {
      name: "manga/[source]/[id]/sources",
      params: { source: "anilist", id: "1" },
    };
    const stack = {
      index: 2,
      routes: [
        { name: "index" },
        { name: "manga/[source]/[id]/index" },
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
      "manga/[source]/[id]/index",
      "manga/[source]/[id]/sources",
    ]);
  });
});

describe("routePath", () => {
  test("fills the params and drops index", () => {
    expect(
      routePath({
        name: "manga/[source]/[id]/index",
        params: { source: "anilist", id: "151460" },
      }),
    ).toBe("/manga/anilist/151460");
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
  test("moves a manga link posted by an older build", () => {
    expect(linkHref("anipoex://manga/1")).toBe("/manga/anilist/1");
    expect(linkHref("anipoex://manga/1/reader?chapter=c")).toBe(
      "/manga/anilist/1/reader?chapter=c",
    );
  });

  test("drops the scheme and moves Activity's old path", () => {
    expect(linkHref("anipoex://manga/anilist/1")).toBe("/manga/anilist/1");
    expect(linkHref("anipoex://settings/activity?filter=send")).toBe(
      "/activity?filter=send",
    );
    expect(linkHref("anipoex://settings/activity-log")).toBe(
      "/settings/activity-log",
    );
  });
});
