import { describe, expect, it } from "bun:test";
import { mangaKey } from "./manga-key";
import {
  DETAIL_ROUTE,
  DETAIL_SHEETS,
  isOverDetail,
  isSheetOverDetail,
  READER_ROUTE,
  readerHref,
  sourceListHref,
  sourceListKey,
} from "./source-list-href";

const KEY = mangaKey("anilist", 12);
const LOCAL = mangaKey("local", "12");
const params = (source: string, id: string) => ({ source, id });

describe("sourceListHref", () => {
  it("links the manga's source list", () => {
    expect(sourceListHref(KEY)).toEqual({
      pathname: "/manga/[source]/[id]/sources",
      params: params("anilist", "12"),
    });
  });

  it("asks for it raised", () => {
    expect(sourceListHref(LOCAL, true)).toEqual({
      pathname: "/manga/[source]/[id]/sources",
      params: { ...params("local", "12"), expanded: "1" },
    });
  });
});

it("readerHref opens a chapter", () => {
  expect(readerHref(KEY, "/c/1")).toEqual({
    pathname: "/manga/[source]/[id]/reader",
    params: { ...params("anilist", "12"), chapter: "/c/1" },
  });
});

describe("isOverDetail", () => {
  const detail = (source: string, id: string) => ({
    name: DETAIL_ROUTE,
    params: params(source, id),
  });
  const list = { name: DETAIL_SHEETS.sources, params: params("anilist", "12") };

  it("is true with the manga's detail right under the list", () => {
    expect(
      isOverDetail({ routes: [detail("anilist", "12"), list], index: 1 }, KEY),
    ).toBe(true);
  });

  it("is false when a link opened the list alone", () => {
    expect(isOverDetail({ routes: [list], index: 0 }, KEY)).toBe(false);
  });

  it("is false over another manga's detail", () => {
    const routes = (d: ReturnType<typeof detail>) => ({
      routes: [d, list],
      index: 1,
    });
    expect(isOverDetail(routes(detail("anilist", "7")), KEY)).toBe(false);
    // Same id, other source.
    expect(isOverDetail(routes(detail("local", "12")), KEY)).toBe(false);
  });
});

describe("isSheetOverDetail", () => {
  const detail = { name: DETAIL_ROUTE, params: params("anilist", "12") };
  const top = (name: string) => ({
    routes: [detail, { name, params: params("anilist", "12") }],
    index: 1,
  });

  it("counts every sheet over the detail", () => {
    for (const sheet of Object.values(DETAIL_SHEETS))
      expect(isSheetOverDetail(top(sheet), KEY)).toBe(true);
  });

  it("is false for a page pushed over it", () => {
    expect(isSheetOverDetail(top(READER_ROUTE), KEY)).toBe(false);
  });
});

describe("sourceListKey", () => {
  it("reads the manga whose source list is open", () => {
    expect(sourceListKey("/manga/anilist/12/sources")).toBe(KEY);
    expect(sourceListKey("/manga/local/12/sources")).toBe(LOCAL);
  });

  it("is null anywhere else", () => {
    expect(sourceListKey("/manga/anilist/12")).toBeNull();
    expect(sourceListKey("/manga/anilist/12/reader")).toBeNull();
    expect(sourceListKey("/manga/12/sources")).toBeNull();
    expect(sourceListKey("/manga/other/12/sources")).toBeNull();
    expect(sourceListKey("/extensions/repos")).toBeNull();
  });
});
