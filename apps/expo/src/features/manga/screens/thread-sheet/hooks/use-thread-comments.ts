import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  ForumRepliesDocument,
  type ForumRepliesQuery,
} from "@/features/manga/graphql/thread-comments.generated";
import { usePagePace } from "@/features/manga/hooks/use-page-pace";
import {
  flattenThread,
  parseThreadTree,
  type ThreadNode,
  type ThreadRow,
} from "@/features/manga/utils/thread-tree";
import { mergeCommentPage } from "@/features/manga/utils/threads";
import { heldUntil, holdFor, rateLimitWait } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { announce } from "@/utils/announce";
import { POLL_IDLE_MS, POLL_MS } from "../constants";

type Comment = NonNullable<
  NonNullable<NonNullable<ForumRepliesQuery["Page"]>["threadComments"]>[number]
>;

/** "2 new comments", or just "New comments" when they began a next page. */
const freshLabel = (count: number) =>
  count === 0
    ? "New comments"
    : `${count} new ${count === 1 ? "comment" : "comments"}`;

/** A list row; `opens` when replies follow it one indent in. */
export type CommentRow = ThreadRow & { opens: boolean };

// One node per cached comment: Apollo keeps unchanged comments as the same
// objects, so their rows' `node` props stay equal across pages and polls.
const roots = new WeakMap<Comment, ThreadNode>();

function rootOf(comment: Comment): ThreadNode | undefined {
  let node = roots.get(comment);
  if (!node) {
    if (!comment.user || comment.comment === null) return;
    node = {
      id: comment.id,
      comment: comment.comment,
      createdAt: comment.createdAt,
      likeCount: comment.likeCount,
      isLiked: comment.isLiked === true,
      isLocked: comment.isLocked === true,
      siteUrl: comment.siteUrl ?? undefined,
      user: {
        id: comment.user.id,
        name: comment.user.name,
        avatar: comment.user.avatar?.medium ?? undefined,
      },
      replies: parseThreadTree(comment.childComments),
    };
    roots.set(comment, node);
  }
  return node;
}

/**
 * A thread's comments, oldest first, 25 top-level ones a page, with their
 * reply trees as rows. The last loaded page is asked again every minute while
 * the sheet is used, so new comments land at the end.
 */
export function useThreadComments(threadId: number) {
  // The page the list starts at: 1, or the last after "Jump to latest".
  const [start, setStart] = useState(1);
  const [paging, setPaging] = useState(false);
  // The start page a later page failed for: a jump starts clean.
  const [failedFor, setFailedFor] = useState<number>();
  const failed = failedFor === start;
  const pace = usePagePace();
  const [unfolded, setUnfolded] = useState<ReadonlySet<number>>(new Set());
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  // What polls found: new comments on the page asked, and whether a next began.
  const [fresh, setFresh] = useState<{ count: number; next: boolean }>();
  const { data, dataState, loading, error, networkStatus, fetchMore, refetch } =
    useQuery(ForumRepliesDocument, {
      variables: { threadId, page: start },
      fetchPolicy: "cache-first",
      // The sheet shows its own failure, with its retry.
      context: { silent: true },
    });
  const page = dataState === "complete" ? data.Page : undefined;
  if (failed && !paging && networkStatus === NetworkStatus.refetch)
    setFailedFor(undefined);
  const current = page?.pageInfo?.currentPage ?? start;
  const lastPage = page?.pageInfo?.lastPage ?? current;

  const comments = page?.threadComments;
  const rows = useMemo(() => {
    const nodes = (comments ?? []).flatMap((comment) => {
      const node = comment && rootOf(comment);
      return node ? [node] : [];
    });
    const flat = flattenThread(nodes, (id) => unfolded.has(id));
    return flat.map(
      (row, i): CommentRow => ({
        ...row,
        opens: (flat[i + 1]?.indent ?? 0) > row.indent,
      }),
    );
  }, [comments, unfolded]);

  const busy = loading || paging;
  const moreFailed = !busy && (failed || (!!error && !!page));
  const ended = !!page && !page.pageInfo?.hasNextPage;

  // Polls only while the sheet is used: opened, paged or unfolded lately.
  const usedAt = useRef(Date.now());
  const poll = useRef<() => void>(() => {});
  const startNow = useRef(start);
  useEffect(() => {
    startNow.current = start;
    poll.current = () => {
      if (busy || !page) return;
      if (Date.now() - usedAt.current > POLL_IDLE_MS) return;
      // AniList's 429 holds polls with every background read; never a send.
      if (Date.now() < heldUntil()) return;
      if (AppState.currentState !== "active" || !network$.online.peek()) return;
      const known = new Set(comments?.map((comment) => comment?.id));
      const hadNext = !!page.pageInfo?.hasNextPage;
      fetchMore({
        variables: { page: current },
        updateQuery: mergeCommentPage,
      }).then(
        ({ data: got }) => {
          if (startNow.current !== start) return;
          const count = (got?.Page?.threadComments ?? []).filter(
            (comment) => comment && !known.has(comment.id),
          ).length;
          const next = !hadNext && !!got?.Page?.pageInfo?.hasNextPage;
          if (!count && !next) return;
          setFresh((prev) => ({
            count: (prev?.count ?? 0) + count,
            next: next || !!prev?.next,
          }));
          announce(freshLabel(count), { queue: true });
        },
        (error: unknown) => {
          const wait = rateLimitWait(error);
          if (wait) holdFor(wait);
        },
      );
    };
  });
  useEffect(() => {
    const timer = setInterval(() => poll.current(), POLL_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (moreFailed) announce("Couldn't load more comments");
  }, [moreFailed]);

  const load = (tapped: boolean) => {
    if (busy || !page || (ended && !failed)) return;
    // A retry is a tap, past the pace.
    if (!moreFailed && !pace.take(tapped)) return;
    usedAt.current = Date.now();
    setFresh(undefined);
    setFailedFor(undefined);
    setPaging(true);
    fetchMore({
      variables: { page: current + 1 },
      updateQuery: mergeCommentPage,
    }).then(
      () => setPaging(false),
      (error: unknown) => {
        // Rate limited: the footer waits for a Load more tap, not a retry.
        const wait = rateLimitWait(error);
        if (wait) {
          holdFor(wait);
          pace.pause();
        } else setFailedFor(start);
        setPaging(false);
      },
    );
  };

  const toggleSpoilers = (id: number) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  return {
    rows,
    /** The page the list starts at, where a new comment on the thread goes. */
    start,
    /** The top-level comment a shown comment or reply sits under. */
    rootIdOf: (id: number) => {
      let root: number | undefined;
      for (const row of rows) {
        if (row.kind !== "comment") continue;
        if (row.indent === 0) root = row.id;
        if (row.id === id) return root;
      }
    },
    /** Page 1 (or the jumped-to page) is in. */
    complete: !!page,
    loading: !page && loading,
    /** The first page failed: nothing to show but a retry. */
    failed: !page && !loading && !!error,
    retry: () => void refetch(),
    busy,
    moreFailed,
    ended,
    loadMore: () => load(false),
    /** Paged too fast: the footer's button asks for the next page. */
    paused: pace.paused,
    /** More pages than the ones loaded, from the start. */
    canJump: start === 1 && lastPage > current,
    /** Opens the last page, where the newest comments are. */
    jumpToLatest: () => {
      usedAt.current = Date.now();
      setFresh(undefined);
      setStart(lastPage);
    },
    /** Started at the last page: back to the first. */
    fromStart:
      start > 1
        ? () => {
            setFresh(undefined);
            setStart(1);
          }
        : undefined,
    /** The pill's label while polls have found comments since. */
    fresh: fresh && freshLabel(fresh.count),
    /** The pill's tap: the comments are at the end, or on a page to load. */
    seeFresh: () => {
      if (fresh?.next) load(true);
      setFresh(undefined);
    },
    /** Shows or hides the rest of a comment's replies, and says how many. */
    toggleFold: (rootId: number, count: number) => {
      usedAt.current = Date.now();
      const open = !unfolded.has(rootId);
      setUnfolded((prev) => {
        const next = new Set(prev);
        if (!next.delete(rootId)) next.add(rootId);
        return next;
      });
      const replies = `${count} ${count === 1 ? "reply" : "replies"}`;
      announce(`${replies} ${open ? "shown" : "hidden"}`);
    },
    /** Unfolds a comment's replies without a word: a sent reply shows. */
    showReplies: (rootId: number) =>
      setUnfolded((prev) =>
        prev.has(rootId) ? prev : new Set(prev).add(rootId),
      ),
    isRevealed: (commentId: number) => revealed.has(commentId),
    /** Changes with what `isRevealed` says, for a list's `extraData`. */
    revealedKey: [...revealed].join(","),
    toggleSpoilers,
  };
}
