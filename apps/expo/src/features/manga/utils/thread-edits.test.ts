import { describe, expect, it } from "bun:test";
import { InMemoryCache } from "@apollo/client";
import { pageKeyArgs } from "@/graphql/utils";
import { MangaThreadsDocument } from "../graphql/manga-threads.generated";
import {
  ForumRepliesDocument,
  type ForumRepliesQuery,
} from "../graphql/thread-comments.generated";
import {
  addComment,
  addThread,
  editInTree,
  patchComment,
  type SavedComment,
} from "./thread-edits";
import { THREAD_SORTS, type ThreadSortKey } from "./threads";

const user = {
  __typename: "User" as const,
  id: 1,
  name: "user-1",
  avatar: null,
};
const comment = (id: number, childComments: unknown = null) => ({
  __typename: "ThreadComment" as const,
  id,
  comment: `comment ${id}`,
  createdAt: 1,
  likeCount: 0,
  isLiked: false,
  isLocked: false,
  siteUrl: null,
  user,
  childComments,
});
const node = (id: number, childComments: unknown = null) => ({
  id,
  comment: `reply ${id}`,
  childComments,
});
const saved = (id: number): SavedComment => {
  const { childComments, ...rest } = comment(id);
  return rest;
};

function setup(
  ended = true,
  threadComments: ReturnType<typeof comment>[] = [
    comment(1, [node(10, [node(11)])]),
    comment(2),
  ],
) {
  const cache = new InMemoryCache({
    typePolicies: {
      Page: { merge: true },
      Query: { fields: { Page: { keyArgs: pageKeyArgs } } },
    },
  });
  cache.writeQuery({
    query: ForumRepliesDocument,
    variables: { threadId: 9, page: 1 },
    data: {
      Page: {
        __typename: "Page",
        pageInfo: {
          __typename: "PageInfo",
          currentPage: 1,
          hasNextPage: !ended,
          lastPage: 1,
        },
        threadComments,
      },
    },
  });
  const read = () =>
    cache.readQuery<ForumRepliesQuery>({
      query: ForumRepliesDocument,
      variables: { threadId: 9, page: 1 },
    })?.Page?.threadComments ?? [];
  return { cache, read };
}

describe("editInTree", () => {
  const tree = [node(10, [node(11), node(12)]), node(20)];

  it("changes a nested reply and keeps the rest as they were", () => {
    const out = editInTree(tree, 12, (c) => ({ ...c, comment: "edited" }));
    expect(out).toEqual([
      node(10, [node(11), { ...node(12), comment: "edited" }]),
      node(20),
    ]);
    expect((out as unknown[])[1]).toBe(tree[1]);
  });

  it("takes a reply out on null", () => {
    expect(editInTree(tree, 11, () => null)).toEqual([
      node(10, [node(12)]),
      node(20),
    ]);
  });

  it("gives the same tree back when the id isn't there", () => {
    expect(editInTree(tree, 99, () => null)).toBe(tree);
    expect(editInTree(null, 1, () => null)).toBeNull();
  });
});

describe("thread cache edits", () => {
  it("puts a reply under its nested parent", () => {
    const { cache, read } = setup();
    addComment(cache, {
      threadId: 9,
      start: 1,
      ended: true,
      rootId: 1,
      parentId: 11,
      saved: saved(30),
    });
    const tree = read()[0]?.childComments as ReturnType<typeof node>[];
    const parent = (tree[0].childComments as ReturnType<typeof node>[])[0];
    expect(parent.childComments).toMatchObject([
      { id: 30, comment: "comment 30" },
    ]);
  });

  it("puts a reply to a top-level comment last in its tree", () => {
    const { cache, read } = setup();
    addComment(cache, {
      threadId: 9,
      start: 1,
      ended: true,
      rootId: 1,
      parentId: 1,
      saved: saved(31),
    });
    expect(read()[0]?.childComments).toMatchObject([{ id: 10 }, { id: 31 }]);
  });

  it("adds a comment on the thread at the end only when the last page is in", () => {
    const loaded = setup(true);
    addComment(loaded.cache, {
      threadId: 9,
      start: 1,
      ended: true,
      saved: saved(3),
    });
    expect(loaded.read().map((c) => c?.id)).toEqual([1, 2, 3]);

    const more = setup(false);
    addComment(more.cache, {
      threadId: 9,
      start: 1,
      ended: false,
      saved: saved(3),
    });
    expect(more.read().map((c) => c?.id)).toEqual([1, 2]);
  });

  it("adds the first comment to an empty thread", () => {
    const empty = setup(true, []);
    addComment(empty.cache, {
      threadId: 9,
      start: 1,
      ended: true,
      saved: saved(3),
    });
    expect(empty.read().map((c) => c?.id)).toEqual([3]);
  });

  it("edits and removes top-level comments and replies", () => {
    const { cache, read } = setup();
    patchComment(cache, 1, 1, {
      comment: "edited",
      isLiked: true,
      likeCount: 1,
    });
    expect(read()[0]).toMatchObject({
      comment: "edited",
      isLiked: true,
      likeCount: 1,
    });

    patchComment(cache, 1, 11, { comment: "edited reply" });
    expect(read()[0]?.childComments).toMatchObject([
      { id: 10, childComments: [{ id: 11, comment: "edited reply" }] },
    ]);

    patchComment(cache, 1, 10, null);
    expect(read()[0]?.childComments).toEqual([]);

    patchComment(cache, 2, 2, null);
    expect(read().map((c) => c?.id)).toEqual([1]);
  });
});

describe("addThread", () => {
  const row = (id: number, isSticky = false) => ({
    __typename: "Thread" as const,
    id,
    title: `thread ${id}`,
    isSticky,
    isLocked: false,
    isSubscribed: false,
    isLiked: false,
    replyCount: 0,
    likeCount: 0,
    repliedAt: null,
    createdAt: id,
    siteUrl: null,
    user,
    replyUser: null,
    body: `body ${id}`,
  });

  it("puts it first after the pins in the cached Latest and New lists only", () => {
    const cache = new InMemoryCache({
      typePolicies: {
        Page: { merge: true },
        Query: { fields: { Page: { keyArgs: pageKeyArgs } } },
      },
    });
    const vars = (sort: (typeof THREAD_SORTS)[ThreadSortKey]["sort"]) => ({
      mediaId: 5,
      page: 1,
      sort,
    });
    for (const key of ["latest", "popular"] as const)
      cache.writeQuery({
        query: MangaThreadsDocument,
        variables: vars(THREAD_SORTS[key].sort),
        data: {
          Page: {
            __typename: "Page",
            pageInfo: {
              __typename: "PageInfo",
              currentPage: 1,
              hasNextPage: false,
            },
            threads: [row(3, true), row(1)],
          },
        },
      });
    addThread(cache, 5, row(2));
    addThread(cache, 5, row(2));
    const ids = (key: ThreadSortKey) =>
      cache
        .readQuery({
          query: MangaThreadsDocument,
          variables: vars(THREAD_SORTS[key].sort),
        })
        ?.Page?.threads?.map((thread) => thread?.id);
    expect(ids("latest")).toEqual([3, 2, 1]);
    expect(ids("popular")).toEqual([3, 1]);
    expect(ids("new")).toBeUndefined();
  });
});
