import { describe, expect, it } from "bun:test";
import type { ForumRepliesQuery } from "../graphql/thread-comments.generated";
import type { ThreadRowFragment } from "../graphql/thread-fragments.generated";
import { parseAniListMarkdown } from "./anilist-markdown";
import {
  commentSpoken,
  linksOf,
  mergeCommentPage,
  plainText,
  spokenText,
  threadProblem,
  toThreadSummary,
  wrapSpoiler,
} from "./threads";

const NOW = 1_700_000_000_000;
const thread: ThreadRowFragment = {
  __typename: "Thread",
  id: 1,
  title: "Chapter 12 discussion",
  isSticky: true,
  isLocked: false,
  isSubscribed: false,
  isLiked: false,
  replyCount: 1,
  likeCount: 3,
  repliedAt: NOW / 1000 - 2 * 3600,
  createdAt: NOW / 1000 - 9 * 86400,
  siteUrl: "https://example.com/thread/1",
  user: { __typename: "User", id: 1, name: "user-1", avatar: null },
  replyUser: { __typename: "User", id: 2, name: "user-2" },
};

const page = (ids: number[], currentPage: number): ForumRepliesQuery => ({
  Page: {
    __typename: "Page",
    pageInfo: {
      __typename: "PageInfo",
      currentPage,
      hasNextPage: false,
      lastPage: currentPage,
    },
    threadComments: ids.map((id) => ({
      __typename: "ThreadComment",
      id,
      comment: `c${id}`,
      childComments: null,
      createdAt: 0,
      likeCount: 0,
      isLiked: false,
      isLocked: false,
      siteUrl: null,
      user: null,
    })),
  },
});

describe("toThreadSummary", () => {
  it("says the last reply and reads as one sentence", () => {
    const row = toThreadSummary(thread, NOW);
    expect(row.meta).toBe("user-2 replied 2h ago");
    expect(row.spoken).toBe(
      "Chapter 12 discussion, pinned, by user-1, 1 comment, user-2 replied 2 hours ago",
    );
  });

  it("falls back to when it was posted", () => {
    const row = toThreadSummary({ ...thread, replyUser: null }, NOW);
    expect(row.meta).toBe("Posted 1w ago");
  });
});

describe("mergeCommentPage", () => {
  it("appends a next page", () => {
    const merged = mergeCommentPage(page([1, 2], 1), {
      fetchMoreResult: page([3, 4], 2),
    });
    expect(merged.Page?.threadComments?.map((c) => c?.id)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(merged.Page?.pageInfo?.currentPage).toBe(2);
  });

  it("drops a page that lands after a jump or a later page", () => {
    const held = page([1, 2, 3], 3);
    expect(mergeCommentPage(held, { fetchMoreResult: page([2], 2) })).toBe(
      held,
    );
    expect(
      mergeCommentPage(page([1], 1), { fetchMoreResult: page([9], 3) }),
    ).toEqual(page([1], 1));
  });

  it("replaces a refetched last page, new comments at the end", () => {
    const merged = mergeCommentPage(page([1, 2, 3], 2), {
      fetchMoreResult: page([3, 5], 2),
    });
    expect(merged.Page?.threadComments?.map((c) => c?.id)).toEqual([
      1, 2, 3, 5,
    ]);
  });

  it("keeps what it has for an empty page", () => {
    const prev = page([1], 1);
    expect(mergeCommentPage(prev, { fetchMoreResult: page([], 2) })).toBe(prev);
  });
});

describe("spoken text", () => {
  it("hides a spoiler until revealed", () => {
    const blocks = parseAniListMarkdown("It was ~!the **sister**!~ all along");
    expect(spokenText(blocks, false)).toBe("It was Spoiler, hidden. all along");
    expect(spokenText(blocks, true)).toBe("It was the sister all along");
  });

  it("pauses after a hidden spoiler unless the text stops there", () => {
    const blocks = parseAniListMarkdown("It was ~!him!~, sadly");
    expect(spokenText(blocks, false)).toBe("It was Spoiler, hidden, sadly");
  });

  it("keeps the stop right after the placeholder before styled text", () => {
    const blocks = parseAniListMarkdown("~!him!~ **sadly**");
    expect(spokenText(blocks, false)).toBe("Spoiler, hidden. sadly");
  });

  it("keeps a hidden spoiler's link out of the menu", () => {
    const blocks = parseAniListMarkdown(
      "[a](https://a.example) ~![b](https://b.example)!~",
    );
    expect(linksOf(blocks, false).map((l) => l.url)).toEqual([
      "https://a.example",
    ]);
    expect(linksOf(blocks, true)).toHaveLength(2);
  });

  it("doesn't double a paragraph's stop", () => {
    const blocks = parseAniListMarkdown("It was fine.\n\nBut slow\n\nWhy?");
    expect(spokenText(blocks, false)).toBe("It was fine. But slow. Why?");
  });

  it("names the parent and the likes", () => {
    const node = {
      id: 2,
      comment: "Same",
      createdAt: NOW / 1000 - 3600,
      likeCount: 2,
      isLiked: false,
      isLocked: false,
      user: { id: 1, name: "user-1" },
      replies: [],
    };
    expect(commentSpoken(node, "user-3", false, NOW)).toBe(
      "user-1, reply to user-3, 1 hour ago: Same. 2 likes",
    );
    expect(
      commentSpoken({ ...node, comment: "Same." }, undefined, false, NOW),
    ).toBe("user-1, 1 hour ago: Same. 2 likes");
  });

  it("copies a hidden spoiler as a placeholder", () => {
    const blocks = parseAniListMarkdown("~!It was **him**!~\n\n> fair");
    expect(plainText(blocks, false)).toBe("[Spoiler]\n\n> fair");
    expect(plainText(blocks, true)).toBe("It was him\n\n> fair");
  });
});

describe("wrapSpoiler", () => {
  it("wraps the selection and puts the cursor after it", () => {
    expect(wrapSpoiler("it was her", 7, 10)).toEqual({
      text: "it was ~!her!~",
      cursor: 14,
    });
  });

  it("puts empty marks at the cursor with the cursor inside", () => {
    expect(wrapSpoiler("ab", 1, 1)).toEqual({ text: "a~!!~b", cursor: 3 });
  });

  it("takes a backwards or stale selection", () => {
    expect(wrapSpoiler("abc", 3, 1).text).toBe("a~!bc!~");
    expect(wrapSpoiler("ab", 9, 9)).toEqual({ text: "ab~!!~", cursor: 4 });
  });
});

describe("threadProblem", () => {
  it("asks for AniList's minimums, trimmed", () => {
    expect(threadProblem("Short", "A long enough post")).toContain("title");
    expect(threadProblem("A fine title", "  too short ")).toContain("post");
    expect(threadProblem("A fine title", "A long enough post")).toBeUndefined();
  });
});
