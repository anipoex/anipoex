import { expect, it } from "bun:test";
import {
  DETAIL_ROUTE,
  DETAIL_SHEETS,
  READER_ROUTE,
} from "@/features/manga/utils/source-list-href";
import { isUnderSheet } from "./utils";

const stack = (...names: string[]) => ({
  routes: names.map((name) => ({ key: name, name })),
  index: names.length - 1,
});

it("keeps the screen right under a sheet", () => {
  for (const sheet of [
    ...Object.values(DETAIL_SHEETS),
    "manga/add",
    "manga/custom-lists",
    "extensions/repos",
  ])
    expect(isUnderSheet(stack("search", sheet), "search")).toBe(true);
});

it("is false for a screen deeper down, and for the sheet itself", () => {
  const state = stack("search", DETAIL_ROUTE, "manga/add");
  expect(isUnderSheet(state, "search")).toBe(false);
  expect(isUnderSheet(state, "manga/add")).toBe(false);
});

it("is false under a page", () => {
  expect(isUnderSheet(stack(DETAIL_ROUTE, READER_ROUTE), DETAIL_ROUTE)).toBe(
    false,
  );
});
