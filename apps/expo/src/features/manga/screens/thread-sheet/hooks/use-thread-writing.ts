import { useApolloClient, useMutation } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { ThreadQuery } from "@/features/manga/graphql/manga-threads.generated";
import {
  DeleteThreadCommentDocument,
  DeleteThreadDocument,
  SaveThreadCommentDocument,
  ToggleLikeDocument,
  ToggleThreadSubscriptionDocument,
} from "@/features/manga/graphql/thread-mutations.generated";
import { likeBatcher } from "@/features/manga/utils/like-batcher";
import {
  addComment,
  DELETED_TEXT,
  patchComment,
  patchThread,
} from "@/features/manga/utils/thread-edits";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { LikeableType } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { announce } from "@/utils/announce";
import { failed, succeeded } from "@/utils/haptics";
import type { CommentActions } from "../components/comment-item";
import { LIKE_DELAY_MS } from "../constants";
import { deleting$ } from "../state/deleting";
import type { useThreadComments } from "./use-thread-comments";

type Thread = NonNullable<ThreadQuery["Thread"]>;
type Comments = ReturnType<typeof useThreadComments>;

/** What the field sends: a comment on the thread, a reply or an edit. */
export type Target =
  | { kind: "comment" }
  | { kind: "reply"; id: number; rootId: number; name: string }
  | { kind: "edit"; id: number; rootId: number; text: string };

export type SendStatus = "idle" | "sending" | "failed";

const OFFLINE = "You're offline. Try again once you're back.";

/** A like's key: what to flip on AniList and where it sits in the cache. */
const likeKey = (node: ThreadNode, rootId: number | undefined) =>
  node.id < 0 ? `t:${-node.id}` : `c:${rootId ?? node.id}:${node.id}`;

const parseLikeKey = (key: string) => {
  const [kind, root, id] = key.split(":");
  return { thread: kind === "t", rootId: Number(root), id: Number(id ?? root) };
};

/**
 * Writing to an open thread: the reply field's target and sends, edits,
 * deletes, debounced likes and the subscription. Nothing is sent offline.
 */
export function useThreadWriting(
  threadId: number,
  thread: Thread | undefined,
  comments: Comments,
  /** The viewer's thread is gone from AniList. */
  onThreadDeleted: () => void,
) {
  const client = useApolloClient();
  const me = useValue(() => session$.user.get()?.id);
  const online = useValue(network$.online);
  const [target, setTarget] = useState<Target>({ kind: "comment" });
  const [status, setStatus] = useState<SendStatus>("idle");
  const [drafted, setDrafted] = useState(false);
  // Bumped by Reply and Edit, so the field takes focus each time.
  const [focusKey, setFocusKey] = useState(0);

  const [save] = useMutation(SaveThreadCommentDocument, {
    // The field shows "Not sent" itself; a retry could post it twice.
    context: { silent: true, noRetry: true },
  });
  const [destroy] = useMutation(DeleteThreadCommentDocument, {
    context: { errorMessage: "Couldn't delete the comment" },
  });
  const [destroyThread] = useMutation(DeleteThreadDocument, {
    context: { errorMessage: "Couldn't delete the thread" },
  });
  const [toggleSubscription] = useMutation(ToggleThreadSubscriptionDocument, {
    context: { errorMessage: "Couldn't change the subscription" },
  });

  const [likes] = useState(() =>
    likeBatcher({
      delay: LIKE_DELAY_MS,
      send: async (key) => {
        const { thread, id } = parseLikeKey(key);
        const { data } = await client.mutate({
          mutation: ToggleLikeDocument,
          variables: {
            id,
            type: thread ? LikeableType.Thread : LikeableType.ThreadComment,
          },
          // A retry would flip it back.
          context: { silent: true, noRetry: true },
        });
        const liked = data?.ToggleLikeV2;
        if (!liked || !("likeCount" in liked)) throw new Error("No answer");
        return { liked: liked.isLiked === true, count: liked.likeCount };
      },
      show: (key, { liked, count }) => {
        const { thread, rootId, id } = parseLikeKey(key);
        const patch = { isLiked: liked, likeCount: count };
        if (thread) patchThread(client.cache, id, patch);
        else patchComment(client.cache, rootId, id, patch);
      },
      failed: () => {
        failed();
        toast.error("Couldn't change the like");
      },
    }),
  );

  const signedIn = me !== undefined;
  const locked = thread?.isLocked === true;

  // One send at a time: render state lags a second tap.
  const sending = useRef(false);
  // A "Not sent" goes once the target changes; "Sending…" stays until it lands.
  const settle = () => {
    if (!sending.current) setStatus("idle");
  };

  const refuseOffline = () => {
    if (network$.online.peek()) return false;
    toast.error(OFFLINE);
    return true;
  };

  const writing = {
    signedIn,
    me,
    locked,
    online,
    target,
    status,
    focusKey,
    /** The field holds text: closing would lose it. */
    drafted,
    setDrafted,
    /** Answers `node`: its name goes over the field. */
    reply: (node: ThreadNode) => {
      const rootId = comments.rootIdOf(node.id);
      if (node.id < 0 || rootId === undefined) setTarget({ kind: "comment" });
      else
        setTarget({ kind: "reply", id: node.id, rootId, name: node.user.name });
      settle();
      setFocusKey((key) => key + 1);
    },
    /** Opens the field filled with `node`'s text. */
    edit: (node: ThreadNode) => {
      const rootId = comments.rootIdOf(node.id);
      if (rootId === undefined) return;
      setTarget({ kind: "edit", id: node.id, rootId, text: node.comment });
      settle();
      setFocusKey((key) => key + 1);
    },
    /** Back to a comment on the thread; the field keeps its draft. */
    cancel: () => {
      setTarget({ kind: "comment" });
      settle();
    },
    /** Sends `text` to the target; true once AniList has it. */
    send: async (text: string) => {
      const comment = text.trim();
      if (!comment || sending.current || refuseOffline()) return false;
      const sent = target;
      sending.current = true;
      setStatus("sending");
      try {
        if (sent.kind === "edit")
          await save({
            variables: { id: sent.id, comment },
            update: (cache, { data }) => {
              const saved = data?.SaveThreadComment;
              // A top-level comment updates through its own cache object.
              if (saved && sent.rootId !== sent.id)
                patchComment(cache, sent.rootId, sent.id, {
                  comment: saved.comment,
                });
            },
          });
        else {
          const { start, ended } = comments;
          await save({
            variables: {
              threadId,
              parentCommentId: sent.kind === "reply" ? sent.id : undefined,
              comment,
            },
            update: (cache, { data }) => {
              const saved = data?.SaveThreadComment;
              if (!saved) return;
              addComment(cache, {
                threadId,
                start,
                ended,
                ...(sent.kind === "reply" && {
                  rootId: sent.rootId,
                  parentId: sent.id,
                }),
                saved,
              });
            },
          });
          // A new reply shows under its parent, even past the fold.
          if (sent.kind === "reply") comments.showReplies(sent.rootId);
        }
        succeeded();
        // Reply or Edit tapped meanwhile keeps its new target.
        setTarget((now) => (now === sent ? { kind: "comment" } : now));
        setStatus("idle");
        announce(sent.kind === "edit" ? "Saved" : "Sent");
        return true;
      } catch {
        failed();
        setStatus("failed");
        announce("Not sent");
        return false;
      } finally {
        sending.current = false;
      }
    },
    /** Deletes `node`, or the thread from its post; its menu row asks first. */
    remove: async (node: ThreadNode) => {
      if (refuseOffline() || deleting$[node.id].peek()) return;
      if (node.id < 0) {
        if (sending.current) return;
        sending.current = true;
        deleting$[node.id].set(true);
        try {
          const { data } = await destroyThread({ variables: { id: threadId } });
          if (!data?.DeleteThread?.deleted) {
            toast.error("Couldn't delete the thread");
            failed();
            return;
          }
          succeeded();
          onThreadDeleted();
        } catch {
          failed();
        } finally {
          sending.current = false;
          deleting$[node.id].delete();
        }
        return;
      }
      deleting$[node.id].set(true);
      const rootId = comments.rootIdOf(node.id) ?? node.id;
      if (target.kind !== "comment" && target.id === node.id)
        setTarget({ kind: "comment" });
      try {
        const { data } = await destroy({
          variables: { id: node.id },
          update: (cache, { data }) => {
            if (!data?.DeleteThreadComment?.deleted) return;
            patchComment(
              cache,
              rootId,
              node.id,
              node.replies.length ? { comment: DELETED_TEXT } : null,
            );
            patchThread(cache, threadId, { replies: -1 });
          },
        });
        if (!data?.DeleteThreadComment?.deleted) {
          toast.error("Couldn't delete the comment");
          failed();
          return;
        }
        announce("Comment deleted");
      } catch {
        failed();
      } finally {
        deleting$[node.id].delete();
      }
    },
    /** Shown at once, sent once taps pause. */
    like: (node: ThreadNode) => {
      if (refuseOffline()) return;
      likes.tap(likeKey(node, comments.rootIdOf(node.id)), {
        liked: node.isLiked,
        count: node.likeCount,
      });
    },
    subscribed: thread?.isSubscribed === true,
    toggleSubscribed: async () => {
      if (!thread || refuseOffline()) return;
      const subscribe = thread.isSubscribed !== true;
      try {
        await toggleSubscription({
          variables: { threadId: thread.id, subscribe },
          optimisticResponse: {
            ToggleThreadSubscription: {
              __typename: "Thread",
              id: thread.id,
              isSubscribed: subscribe,
            },
          },
        });
        announce(subscribe ? "Subscribed" : "Unsubscribed");
      } catch {
        failed();
      }
    },
  };

  // The rows' callbacks stay the same objects, so memo rows skip a render.
  const latest = useRef(writing);
  useEffect(() => {
    latest.current = writing;
  });
  const [actions] = useState<CommentActions>(() => ({
    reply: (node) => latest.current.reply(node),
    like: (node) => latest.current.like(node),
    edit: (node) => latest.current.edit(node),
    remove: (node) => void latest.current.remove(node),
  }));

  return { ...writing, actions: signedIn ? actions : undefined };
}
