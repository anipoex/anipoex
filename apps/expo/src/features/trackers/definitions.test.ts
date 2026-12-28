import { expect, it } from "bun:test";
import { mangaupdates } from "./definitions";

it("links a series by its id in base 36, exact past 2^53", () => {
  const page = "https://www.mangaupdates.com/series";
  expect(mangaupdates.mangaUrl("65634027388")).toBe(`${page}/u5gszng`);
  // 2^53 + 1, which a number would round down.
  expect(mangaupdates.mangaUrl("9007199254740993")).toBe(
    `${page}/${9007199254740993n.toString(36)}`,
  );
});
