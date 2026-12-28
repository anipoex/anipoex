import { expect, test } from "bun:test";
import { loadAhead, loadPage } from "./load-page";

const page = { index: 0, imageUrl: "https://example.com/1.png", headers: {} };

test("a page's row and the read-ahead share one request", async () => {
  let calls = 0;
  const fetchPage = async () => `file-${++calls}`;
  const both = [
    loadPage("source-1", page, fetchPage),
    loadPage("source-1", page, fetchPage),
  ];
  expect(await Promise.all(both)).toEqual(["file-1", "file-1"]);
});

test("a failed page is asked for again", async () => {
  const failing = async () => {
    throw new Error("HTTP error 503");
  };
  await expect(loadPage("source-1", page, failing)).rejects.toThrow("503");
  expect(await loadPage("source-1", page, async () => "file")).toBe("file");
});

test("the read-ahead skips the page on screen and downloaded ones", () => {
  const pages = Array.from({ length: 9 }, (_, index) => ({
    ...page,
    index,
    ...(index === 3 && { local: true as const }),
  }));
  const asked: number[] = [];
  loadAhead("source-1", pages, 2, async (_, { index }) => {
    asked.push(index);
    return "file";
  });
  expect(asked).toEqual([2, 4, 5, 6]);
});
