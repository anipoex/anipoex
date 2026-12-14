import { useQuery } from "@apollo/client/react";
import { useLocalSearchParams, useNavigation } from "expo-router";
import { ThreadDocument } from "@/features/manga/graphql/manga-threads.generated";
import { useSheetOver } from "@/features/manga/hooks/use-sheet-over";
import { isOverDetail } from "@/features/manga/utils/source-list-href";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { threadHref } from "@/features/manga/utils/threads";
import { useThreadComments } from "./use-thread-comments";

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

  // Opened from its row, the cached row answers; a cold link asks.
  const { data, dataState } = useQuery(ThreadDocument, {
    variables: { id: Number(threadId) },
    fetchPolicy: "cache-first",
  });
  const thread = dataState === "complete" ? data.Thread : undefined;
  const comments = useThreadComments(Number(threadId));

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

  return {
    thread,
    title: thread?.title?.trim() || "Thread",
    post,
    comments,
    /** Leaves this route only, as the source list does. */
    close: () => navigation.goBack(),
  };
}
