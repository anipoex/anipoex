import type { ApolloCache } from "@apollo/client";
import { MangaThreadsDocument } from "../graphql/manga-threads.generated";
import { ForumRepliesDocument } from "../graphql/thread-comments.generated";
import type {
  SaveThreadCommentMutation,
  SaveThreadMutation,
} from "../graphql/thread-mutations.generated";
import { THREAD_SORTS } from "./threads";

type Rec = Record<string, unknown>;
export type SavedComment = NonNullable<
  SaveThreadCommentMutation["SaveThreadComment"]
>;

/** Top-level comments on a page of ForumReplies. */
const PER_PAGE = 25;

/** What a deleted comment with replies says: AniList keeps its replies. */
export const DELETED_TEXT = "Comment deleted";

const isRecord = (value: unknown): value is Rec =>
  typeof value === "object" && value !== null;

/**
 * `comments` (a `childComments` tree) with the one of `id` changed by `edit`,
 * or taken out when it gives `null`. The same value when `id` isn't there.
 */
export function editInTree(
  comments: unknown,
  id: number,
  edit: (comment: Rec) => Rec | null,
): unknown {
  if (!Array.isArray(comments)) return comments;
  let changed = false;
  const out = comments.flatMap((comment) => {
    if (!isRecord(comment)) return [comment];
    if (comment.id === id) {
      changed = true;
      const next = edit(comment);
      return next ? [next] : [];
    }
    const replies = editInTree(comment.childComments, id, edit);
    if (replies === comment.childComments) return [comment];
    changed = true;
    return [{ ...comment, childComments: replies }];
  });
  return changed ? out : comments;
}

/** A tree's replies with `reply` last among them. */
export const appendTo = (comments: unknown, reply: Rec) => [
  ...(Array.isArray(comments) ? comments : []),
  reply,
];

/** A saved comment as a node of AniList's `childComments`. */
const asTreeNode = ({ __typename, ...comment }: SavedComment): Rec => ({
  ...comment,
  childComments: null,
});

const commentRef = (cache: ApolloCache, id: number) =>
  cache.identify({ __typename: "ThreadComment", id });

const threadRef = (cache: ApolloCache, id: number) =>
  cache.identify({ __typename: "Thread", id });

export type CommentPatch = Partial<
  Pick<SavedComment, "comment" | "likeCount" | "isLiked">
>;

/**
 * Changes a cached comment: a top-level one is its own cache object, a reply
 * sits in its root's `childComments`. `null` takes it out.
 */
export function patchComment(
  cache: ApolloCache,
  rootId: number,
  id: number,
  patch: CommentPatch | null,
) {
  if (rootId === id) {
    if (!patch) {
      cache.evict({ id: commentRef(cache, id) });
      cache.gc();
      return;
    }
    cache.modify({
      id: commentRef(cache, id),
      fields: Object.fromEntries(
        Object.entries(patch).map(([field, value]) => [field, () => value]),
      ),
    });
    return;
  }
  cache.modify({
    id: commentRef(cache, rootId),
    fields: {
      childComments: (tree) =>
        editInTree(tree, id, (comment) =>
          patch ? { ...comment, ...patch } : null,
        ),
    },
  });
}

/** The thread's own post: its like, or its comment count. */
export function patchThread(
  cache: ApolloCache,
  id: number,
  patch: { isLiked?: boolean; likeCount?: number; replies?: number },
) {
  const { replies, ...rest } = patch;
  cache.modify({
    id: threadRef(cache, id),
    fields: {
      ...Object.fromEntries(
        Object.entries(rest).map(([field, value]) => [field, () => value]),
      ),
      ...(replies && {
        replyCount: (count: number | null) =>
          Math.max(0, (count ?? 0) + replies),
      }),
    },
  });
}

/**
 * Puts a sent reply under its parent. A comment on the thread joins the end of
 * the list only when its last page is loaded (`ended`); paging brings it later.
 */
export function addComment(
  cache: ApolloCache,
  {
    threadId,
    start,
    ended,
    rootId,
    parentId,
    saved,
  }: {
    threadId: number;
    /** The page the sheet's list starts at. */
    start: number;
    ended: boolean;
    rootId?: number;
    parentId?: number;
    saved: SavedComment;
  },
) {
  patchThread(cache, threadId, { replies: 1 });
  if (rootId === undefined || parentId === undefined) {
    if (!ended) return;
    cache.updateQuery(
      { query: ForumRepliesDocument, variables: { threadId, page: start } },
      (data) => {
        const held = data?.Page?.threadComments ?? [];
        // A poll may have brought it, and a full last page sends it to the next.
        if (!data?.Page || held.some((comment) => comment?.id === saved.id))
          return;
        if (held.length > 0 && held.length % PER_PAGE === 0) return;
        return {
          ...data,
          Page: {
            ...data.Page,
            threadComments: [...held, { ...saved, childComments: null }],
          },
        };
      },
    );
    return;
  }
  const node = asTreeNode(saved);
  cache.modify({
    id: commentRef(cache, rootId),
    fields: {
      childComments: (tree) =>
        parentId === rootId
          ? appendTo(tree, node)
          : editInTree(tree, parentId, (parent) => ({
              ...parent,
              childComments: appendTo(parent.childComments, node),
            })),
    },
  });
}

/**
 * Puts a new thread first after the pinned ones in the cached Latest and New
 * lists. Popular ranks by comments, so it waits for that list's next read.
 */
export function addThread(
  cache: ApolloCache,
  mediaId: number,
  thread: NonNullable<SaveThreadMutation["SaveThread"]>,
) {
  for (const { sort } of [THREAD_SORTS.latest, THREAD_SORTS.new])
    cache.updateQuery(
      { query: MangaThreadsDocument, variables: { mediaId, page: 1, sort } },
      (data) => {
        const held = data?.Page?.threads ?? [];
        if (!data?.Page || held.some((row) => row?.id === thread.id)) return;
        const pins = held.findIndex((row) => !row?.isSticky);
        const at = pins < 0 ? held.length : pins;
        const threads = [...held.slice(0, at), thread, ...held.slice(at)];
        return { ...data, Page: { ...data.Page, threads } };
      },
    );
}
