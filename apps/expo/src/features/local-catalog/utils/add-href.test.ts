import { expect, it } from "bun:test";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { addMangaHref, editMangaHref, trackHref } from "./add-href";

it("carries the title and list into the sheet and on to the detail", () => {
  expect(String(addMangaHref())).toBe("/manga/add");
  expect(
    String(addMangaHref({ title: "Example & Q", list: "custom:Weekly picks" })),
  ).toBe("/manga/add?title=Example+%26+Q&list=custom%3AWeekly+picks");
  const key = mangaKey("local", "4301");
  expect(String(trackHref(key))).toBe("/manga/local/4301?track=1");
  expect(String(editMangaHref(key))).toBe("/manga/add?edit=4301");
});
