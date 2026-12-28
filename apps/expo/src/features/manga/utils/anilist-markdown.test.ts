import { describe, expect, it } from "bun:test";
import { parseAniListMarkdown } from "./anilist-markdown";
import threads from "./fixtures/anilist-threads.json";

describe("parseAniListMarkdown", () => {
  it("reads bold, italic, strike and links, nested", () => {
    expect(
      parseAniListMarkdown("a __b *c*__ ~~d~~ [e](https://x.com/e)"),
    ).toEqual([
      {
        kind: "paragraph",
        spans: [
          { text: "a " },
          { text: "b ", bold: true },
          { text: "c", bold: true, italic: true },
          { text: " " },
          { text: "d", strike: true },
          { text: " " },
          { text: "e", href: "https://x.com/e" },
        ],
      },
    ]);
  });

  it("leaves underscores inside words alone", () => {
    expect(parseAniListMarkdown("snake_case_name")).toEqual([
      { kind: "paragraph", spans: [{ text: "snake_case_name" }] },
    ]);
  });

  it("carries a spoiler across lines and over images", () => {
    expect(
      parseAniListMarkdown("a ~!b\nimg220(https://x.com/i.png)\nc!~ d"),
    ).toEqual([
      {
        kind: "paragraph",
        spans: [{ text: "a " }, { text: "b", spoiler: true }],
      },
      { kind: "image", url: "https://x.com/i.png", spoiler: true },
      {
        kind: "paragraph",
        spans: [{ text: "c", spoiler: true }, { text: " d" }],
      },
    ]);
  });

  it("keeps a lone ~! as text and closes a spoiler past a strike", () => {
    expect(parseAniListMarkdown("so cute~! anyway\nnext")).toEqual([
      { kind: "paragraph", spans: [{ text: "so cute~! anyway" }] },
      { kind: "paragraph", spans: [{ text: "next" }] },
    ]);
    expect(parseAniListMarkdown("~!~~a~~!~ after")).toEqual([
      {
        kind: "paragraph",
        spans: [{ text: "a", strike: true, spoiler: true }, { text: " after" }],
      },
    ]);
  });

  it("keeps a style around a spoiler", () => {
    expect(parseAniListMarkdown("**b ~!s!~ m**")).toEqual([
      {
        kind: "paragraph",
        spans: [
          { text: "b ", bold: true },
          { text: "s", bold: true, spoiler: true },
          { text: " m", bold: true },
        ],
      },
    ]);
  });

  it("splits a line around an image and reads quotes and <br>", () => {
    expect(parseAniListMarkdown("> q<br>x img(https://x.com/i.png) y")).toEqual(
      [
        { kind: "quote", spans: [{ text: "q" }] },
        { kind: "paragraph", spans: [{ text: "x " }] },
        { kind: "image", url: "https://x.com/i.png" },
        { kind: "paragraph", spans: [{ text: " y" }] },
      ],
    );
  });

  it("drops centering and keeps any other markup as text", () => {
    expect(parseAniListMarkdown("~~~center~~~ youtube(id)")).toEqual([
      { kind: "paragraph", spans: [{ text: "center youtube(id)" }] },
    ]);
  });

  it("parses every fixture body without losing its images or spoilers", () => {
    for (const thread of [
      ...threads.data.a.threads,
      ...threads.data.b.threads,
    ]) {
      const blocks = parseAniListMarkdown(thread.body);
      const images = thread.body.match(/img\d*%?\(/gi)?.length ?? 0;
      expect(blocks.filter((block) => block.kind === "image")).toHaveLength(
        images,
      );
      const spoiled = blocks.some((block) =>
        block.kind === "image"
          ? block.spoiler
          : block.spans.some((span) => span.spoiler),
      );
      expect(spoiled).toBe(thread.body.includes("~!"));
    }
  });
});
