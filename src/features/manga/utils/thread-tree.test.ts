import { describe, expect, it } from "bun:test";
import comments from "./fixtures/anilist-thread-comments.json";
import tree from "./fixtures/anilist-thread-tree.json";
import {
  FOLDED_REPLIES,
  flattenThread,
  parseThreadTree,
  type ThreadNode,
} from "./thread-tree";

const roots = parseThreadTree(tree.data.a.threadComments);
const count = (nodes: ThreadNode[]): number =>
  nodes.reduce((n, node) => n + 1 + count(node.replies), 0);
const depth = (nodes: ThreadNode[]): number =>
  Math.max(0, ...nodes.map((node) => 1 + depth(node.replies)));

describe("parseThreadTree", () => {
  it("reads a signed-in page's reply trees", () => {
    expect(roots.map((root) => root.id)).toEqual([1, 7]);
    expect(count(roots)).toBe(23);
    expect(depth(roots)).toBe(8);
    expect(roots[0].replies[0].user).toEqual({
      id: 2,
      name: "user-2",
      avatar: "https://example.com/avatar/2.png",
    });
  });

  it("reads a signed-out page, whose trees are null, as comments without replies", () => {
    const flat = parseThreadTree(comments.data.a.threadComments);
    expect(flat).toHaveLength(4);
    expect(flat.every((node) => node.replies.length === 0)).toBe(true);
  });

  it("drops a comment without an id, author or text, with its replies", () => {
    const nodes = parseThreadTree([
      {
        id: 1,
        comment: "a",
        user: { id: 1, name: "a" },
        childComments: [
          {
            id: 2,
            comment: "b",
            user: null,
            childComments: [
              { id: 3, comment: "c", user: { id: 1, name: "a" } },
            ],
          },
          { id: "4", comment: "d", user: { id: 1, name: "a" } },
          { id: 5, comment: "e", user: { id: 1, name: "a" } },
        ],
      },
      "junk",
    ]);
    expect(nodes.map((node) => node.id)).toEqual([1]);
    expect(nodes[0].replies.map((node) => node.id)).toEqual([5]);
  });

  it("reads anything but a list as no comments", () => {
    expect(parseThreadTree(null)).toEqual([]);
    expect(parseThreadTree({})).toEqual([]);
  });
});

describe("flattenThread", () => {
  const unfolded = flattenThread(roots, () => true).filter(
    (row) => row.kind === "comment",
  );

  it("lists every comment depth-first, indents capped at 2", () => {
    expect(unfolded).toHaveLength(23);
    expect(unfolded.map((row) => row.id).slice(0, 6)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(unfolded.map((row) => row.indent).slice(0, 6)).toEqual([
      0, 1, 2, 2, 1, 2,
    ]);
  });

  it("names the parent only where the indent can't show it", () => {
    const [, two, three, four] = unfolded;
    expect(two.kind === "comment" && two.replyTo).toBeUndefined();
    expect(three.kind === "comment" && three.replyTo).toBeUndefined();
    expect(four.kind === "comment" && four.replyTo).toBe("user-3");
  });

  it("names every reply's parent for screen readers", () => {
    const [one, , , four] = unfolded;
    expect(one.kind === "comment" && one.parent).toBeUndefined();
    expect(four.kind === "comment" && four.parent).toBe("user-3");
  });

  it("runs a level's line on only while a sibling follows", () => {
    // 1 › 2 › 3 › 4, then 2's sibling 5 › 6; capped, 4 sits under 3 as a sibling.
    const [, two, three, four, five, six] = unfolded;
    expect(two.guides).toEqual([true]);
    expect(two.last).toBe(false);
    expect(three.guides).toEqual([true, true]);
    expect(four.guides).toEqual([true, false]);
    expect(five.guides).toEqual([false]);
    expect(five.last).toBe(true);
    expect(six.guides).toEqual([false, false]);
  });

  it("folds a root to its first replies and a row with the rest", () => {
    const folded = flattenThread(roots, () => false);
    const first = folded.slice(0, 1 + FOLDED_REPLIES + 1);
    expect(first.map((row) => row.id)).toEqual([1, 2, 3, "more-1"]);
    expect(first[3]).toMatchObject({
      kind: "more",
      rootId: 1,
      count: 3,
      indent: 1,
      open: false,
    });
    expect(first[2].guides).toEqual([true, false]);
    expect(first[2].last).toBe(true);
  });

  it("keeps the fold in place once open, passing the next reply's lines on", () => {
    const rows = flattenThread(roots, () => true).slice(0, 5);
    expect(rows.map((row) => row.id)).toEqual([1, 2, 3, "more-1", 4]);
    expect(rows[3]).toMatchObject({
      kind: "more",
      count: 3,
      open: true,
      indent: 2,
      guides: [true, true],
    });
  });

  it("draws no line beside an open fold that nothing continues", () => {
    const chain = (id: number, rest: number): unknown => ({
      id,
      comment: "x",
      user: { id: 1, name: "a" },
      childComments: rest > 0 ? [chain(id + 1, rest - 1)] : [],
    });
    const rows = flattenThread(parseThreadTree([chain(1, 4)]), () => true);
    expect(rows[3]).toMatchObject({ id: "more-1", guides: [false, true] });
  });

  it("shows a single hidden reply instead of a row for it", () => {
    const root = parseThreadTree([
      {
        id: 1,
        comment: "a",
        user: { id: 1, name: "a" },
        childComments: [
          { id: 2, comment: "b", user: { id: 1, name: "a" } },
          { id: 3, comment: "c", user: { id: 1, name: "a" } },
          { id: 4, comment: "d", user: { id: 1, name: "a" } },
        ],
      },
    ]);
    expect(flattenThread(root, () => false).map((row) => row.id)).toEqual([
      1, 2, 3, 4,
    ]);
  });
});
