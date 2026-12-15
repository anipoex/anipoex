import { useApolloClient, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import type { SheetHeaderAction } from "@/components/blocks/sheet-header";
import { Icons } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast";
import { ThreadDocument } from "@/features/manga/graphql/manga-threads.generated";
import { useConfirmLeave } from "@/features/manga/hooks/use-confirm-leave";
import { useSheetOver } from "@/features/manga/hooks/use-sheet-over";
import { isOverDetail } from "@/features/manga/utils/source-list-href";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { threadHref } from "@/features/manga/utils/threads";
import {
  DISCARD,
  STILL_DELETING,
  STILL_DELETING_COMMENT,
  STILL_SENDING,
} from "../constants";
import { deleting$ } from "../state/deleting";
import { isGone } from "../utils/gone";
import { useThreadComments } from "./use-thread-comments";
import { useThreadWriting } from "./use-thread-writing";

/** The route's thread: its row's cached post, then its comments. */
export function useThreadSheet() {
  const { id, threadId } = useLocalSearchParams<{
    id: string;
    threadId: string;
  }>();
  const navigation = useNavigation();

  useSheetOver(
    (state) => isOverDetail(state, id),
    `/manga/${id}`,
    threadHref(id, Number(threadId)),
  );

  const client = useApolloClient();
  const variables = { id: Number(threadId) };
  // The cached row answers at once; one read checks AniList still has it.
  const { data, dataState, error } = useQuery(ThreadDocument, {
    variables,
    fetchPolicy: "cache-and-network",
    nextFetchPolicy: "cache-first",
    // The sheet says a removed thread is gone; a failed check of a cached one
    // changes nothing on screen.
    context: {
      silent: (error: unknown) =>
        isGone(error) ||
        !!client.readQuery({ query: ThreadDocument, variables }),
    },
  });
  const [deleted, setDeleted] = useState(false);
  const gone = isGone(error) || deleted;
  useEffect(() => {
    if (!gone) return;
    if (deleted) toast.success("Thread deleted");
    else toast.error("This thread no longer exists");
    navigation.goBack();
    // After this screen's query unsubscribes, so eviction can't refetch it.
    return () => {
      client.cache.evict({
        id: client.cache.identify({
          __typename: "Thread",
          id: Number(threadId),
        }),
      });
      client.cache.gc();
    };
  }, [gone, deleted, client, navigation, threadId]);
  const thread = dataState === "complete" ? data.Thread : undefined;
  const comments = useThreadComments(Number(threadId));
  const writing = useThreadWriting(
    Number(threadId),
    thread ?? undefined,
    comments,
    () => setDeleted(true),
  );

  // The post deletes by its negative id; a gone thread leaves without asking.
  const deletingThread = useValue(() => !!deleting$[-Number(threadId)].get());
  const deletingComment = useValue(() =>
    Object.keys(deleting$.get()).some((id) => Number(id) > 0),
  );
  const leave = useConfirmLeave(
    gone
      ? undefined
      : deletingThread
        ? STILL_DELETING
        : writing.status === "sending"
          ? STILL_SENDING
          : deletingComment
            ? STILL_DELETING_COMMENT
            : writing.drafted
              ? DISCARD
              : undefined,
  );

  // The opening post draws as a comment; a negative id keeps its spoilers
  // apart from the comments'.
  const post: ThreadNode | undefined =
    thread?.body && thread.user
      ? {
          id: -thread.id,
          comment: thread.body,
          createdAt: thread.createdAt,
          likeCount: thread.likeCount,
          isLiked: thread.isLiked === true,
          isLocked: thread.isLocked === true,
          siteUrl: thread.siteUrl ?? undefined,
          user: {
            id: thread.user.id,
            name: thread.user.name,
            avatar: thread.user.avatar?.medium ?? undefined,
          },
          replies: [],
        }
      : undefined;

  const replies = thread?.replyCount ?? 0;
  const actions: SheetHeaderAction[] =
    writing.signedIn && thread
      ? [
          {
            icon: writing.subscribed ? Icons.subscribed : Icons.subscribe,
            label: "Subscribe",
            selected: writing.subscribed,
            onPress: () => void writing.toggleSubscribed(),
          },
        ]
      : [];

  return {
    thread,
    title: thread?.title?.trim() || "Thread",
    subtitle: thread
      ? `${replies} ${replies === 1 ? "comment" : "comments"}`
      : undefined,
    /** The header's actions; iOS adds its own Close. */
    actions,
    post,
    comments,
    writing,
    /** What the foot says instead of the field. */
    notice: !writing.signedIn
      ? "Sign in with AniList to comment."
      : writing.locked
        ? "This thread is locked. You can read it but not reply."
        : undefined,
    /** Leaves this route only, as the source list does. */
    close: () => navigation.goBack(),
    /** Web's own dismiss, which asks before `close` like the others. */
    guard: leave.guard,
    dialog: leave.dialog,
  };
}
