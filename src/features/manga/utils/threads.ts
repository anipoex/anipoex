import type { Href } from "expo-router";
import { anilist } from "@/features/trackers/definitions";
import { ThreadSort } from "@/graphql/types.generated";
import { timeAgo } from "@/utils/time-ago";
import type { MangaThreadsQuery } from "../graphql/manga-threads.generated";
import type { ForumRepliesQuery } from "../graphql/thread-comments.generated";
import type { ThreadRowFragment } from "../graphql/thread-fragments.generated";
import {
  type Block,
  parseAniListMarkdown,
  type Span,
} from "./anilist-markdown";
import { keyParts, type MangaKey } from "./manga-key";
import type { ThreadNode } from "./thread-tree";

export type ThreadSortKey = "latest" | "new" | "popular";

export const THREAD_SORTS: Record<
  ThreadSortKey,
  { label: string; sort: ThreadSort[] }
> = {
  latest: {
    label: "Latest",
    sort: [ThreadSort.IsSticky, ThreadSort.RepliedAtDesc],
  },
  new: { label: "New", sort: [ThreadSort.IsSticky, ThreadSort.IdDesc] },
  popular: { label: "Popular", sort: [ThreadSort.ReplyCountDesc] },
};

export const isThreadSort = (value: unknown): value is ThreadSortKey =>
  typeof value === "string" && value in THREAD_SORTS;

/** A thread as its row in Discussions shows it. */
export interface ThreadSummary {
  id: number;
  title: string;
  author: string;
  avatar?: string;
  sticky: boolean;
  locked: boolean;
  replies: number;
  /** "kurogane replied 2h ago", or when it was posted. */
  meta: string;
  /** The row as one sentence for screen readers. */
  spoken: string;
  url?: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function toThreadSummary(
  thread: ThreadRowFragment,
  now = Date.now(),
): ThreadSummary {
  const title = thread.title?.trim() || "Untitled thread";
  const author = thread.user?.name ?? "Someone";
  const replies = thread.replyCount ?? 0;
  const [lead, ago] =
    thread.replyUser && thread.repliedAt
      ? [`${thread.replyUser.name} replied`, timeAgo(thread.repliedAt, now)]
      : ["Posted", timeAgo(thread.createdAt, now)];
  const meta = `${lead} ${ago.short}`;
  return {
    id: thread.id,
    title,
    author,
    avatar: thread.user?.avatar?.medium ?? undefined,
    sticky: thread.isSticky === true,
    locked: thread.isLocked === true,
    replies,
    meta,
    spoken: [
      title,
      thread.isSticky && "pinned",
      thread.isLocked && "locked",
      `by ${author}`,
      plural(replies, "comment"),
      `${lead} ${ago.spoken}`,
    ]
      .filter(Boolean)
      .join(", "),
    url: thread.siteUrl ?? undefined,
  };
}

/** Appends a fetched page of threads, dropping any the last page also had. */
export function mergeThreadPage(
  prev: MangaThreadsQuery,
  { fetchMoreResult }: { fetchMoreResult: MangaThreadsQuery },
): MangaThreadsQuery {
  const held = prev.Page?.threads ?? [];
  const seen = new Set(held.map((thread) => thread?.id));
  const added = (fetchMoreResult.Page?.threads ?? []).filter(
    (thread) => thread && !seen.has(thread.id),
  );
  return {
    Page: {
      __typename: "Page",
      pageInfo: fetchMoreResult.Page?.pageInfo ?? null,
      threads: [...held, ...added],
    },
  };
}

/**
 * Puts a fetched page of comments after the ones before it. Comments come
 * oldest first, so a next page and a refetched last page merge the same way.
 */
export function mergeCommentPage(
  prev: ForumRepliesQuery,
  { fetchMoreResult }: { fetchMoreResult: ForumRepliesQuery },
): ForumRepliesQuery {
  const held = prev.Page?.threadComments ?? [];
  const page = fetchMoreResult.Page?.threadComments ?? [];
  const first = page[0]?.id;
  const at = prev.Page?.pageInfo?.currentPage ?? 1;
  const got = fetchMoreResult.Page?.pageInfo?.currentPage ?? at;
  // A page asked before a jump or a later page lands here late: drop it.
  if (first === undefined || got < at || got > at + 1) return prev;
  return {
    Page: {
      __typename: "Page",
      pageInfo: fetchMoreResult.Page?.pageInfo ?? null,
      threadComments: [
        ...held.filter((comment) => comment && comment.id < first),
        ...page,
      ],
    },
  };
}

/** The manga's forum on AniList. */
export const forumUrl = (id: number) =>
  `${anilist.site}/forum/recent?media=${id}`;

/** A thread's sheet over its manga's detail. */
export const threadHref = (key: MangaKey, threadId: number): Href => ({
  pathname: "/manga/[source]/[id]/thread/[threadId]",
  params: { ...keyParts(key), threadId: String(threadId) },
});

/** The sheet that starts a thread on a manga. */
export const newThreadHref = (key: MangaKey): Href => ({
  pathname: "/manga/[source]/[id]/new-thread",
  params: keyParts(key),
});

/** AniList's Manga forum, the category its manga threads carry. */
export const MANGA_FORUM = 2;

/** AniList's limits for a thread: title 6–120 characters, post 10–30,000. */
export const THREAD_LIMITS = { title: [6, 120], body: [10, 30_000] } as const;

/** Why a new thread can't be sent yet, or undefined once it can. */
export function threadProblem(title: string, body: string) {
  const [titleMin] = THREAD_LIMITS.title;
  const [bodyMin] = THREAD_LIMITS.body;
  if (title.trim().length < titleMin)
    return `The title needs at least ${titleMin} characters.`;
  if (body.trim().length < bodyMin)
    return `The post needs at least ${bodyMin} characters.`;
}

/** A comment's text as screen readers say it, hidden spoilers left out. */
/** Joins parts as sentences, without doubling a stop a part already has. */
const sentences = (parts: string[]) =>
  parts
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce(
      (out, part) =>
        out ? `${out}${/[.!?…:]$/.test(out) ? " " : ". "}${part}` : part,
      "",
    );

const HIDDEN = "Spoiler, hidden";

/** Spans as read aloud: a hidden run is one placeholder, with a stop after it. */
function spokenSpans(spans: Span[], revealed: boolean) {
  let out = "";
  let hidden = false;
  for (const span of spans) {
    if (span.spoiler && !revealed) {
      if (!hidden) out += HIDDEN;
      hidden = true;
      continue;
    }
    if (hidden && span.text.trim()) {
      hidden = false;
      if (!/^\s*[.,!?;:…]/.test(span.text)) {
        out = `${out.trimEnd()}. ${span.text.trimStart()}`;
        continue;
      }
    }
    out += span.text;
  }
  return out;
}

export function spokenText(blocks: Block[], revealed: boolean) {
  return sentences(
    blocks.map((block) =>
      block.kind === "image"
        ? block.spoiler && !revealed
          ? HIDDEN
          : "Image"
        : spokenSpans(block.spans, revealed),
    ),
  );
}

/** A comment as plain text, for Copy: a hidden spoiler stays hidden. */
export const plainText = (blocks: Block[], revealed: boolean) =>
  blocks
    .map((block) => {
      if (block.kind === "image")
        return block.spoiler && !revealed ? "[Spoiler]" : block.url;
      const text = block.spans
        .map((span, i, spans) =>
          span.spoiler && !revealed
            ? spans[i - 1]?.spoiler
              ? ""
              : "[Spoiler]"
            : span.text,
        )
        .join("");
      return block.kind === "quote" ? `> ${text}` : text;
    })
    .join("\n\n");

export const hasSpoiler = (blocks: Block[]) =>
  blocks.some((block) =>
    block.kind === "image"
      ? block.spoiler
      : block.spans.some((span) => span.spoiler),
  );

export interface CommentLink {
  kind: "image" | "link";
  url: string;
}

/** A comment's links and images, for its menu; hidden spoilers left out. */
export const linksOf = (blocks: Block[], revealed: boolean) =>
  blocks.flatMap<CommentLink>((block) =>
    block.kind === "image"
      ? block.spoiler && !revealed
        ? []
        : [{ kind: "image", url: block.url }]
      : block.spans.flatMap((span) =>
          span.href && (revealed || !span.spoiler)
            ? [{ kind: "link", url: span.href }]
            : [],
        ),
  );

// Parsed once per comment text: rows recycle and re-render often.
const parsed = new Map<string, Block[]>();

export function blocksOf(markdown: string): Block[] {
  let blocks = parsed.get(markdown);
  if (!blocks) {
    if (parsed.size > 2000) parsed.clear();
    blocks = parseAniListMarkdown(markdown);
    parsed.set(markdown, blocks);
  }
  return blocks;
}

/** A comment row's label: who, whom it answers, when, what, likes. */
export function commentSpoken(
  node: ThreadNode,
  parent: string | undefined,
  revealed: boolean,
  now = Date.now(),
) {
  const who = parent ? `${node.user.name}, reply to ${parent}` : node.user.name;
  const text = spokenText(blocksOf(node.comment), revealed);
  const likes = node.likeCount > 0 ? plural(node.likeCount, "like") : "";
  return `${who}, ${timeAgo(node.createdAt, now).spoken}: ${sentences([text, likes])}`;
}

/**
 * Wraps the selection in AniList's spoiler marks, or puts empty ones at the
 * cursor, and says where the cursor goes: inside empty marks, after full ones.
 */
export function wrapSpoiler(text: string, start: number, end: number) {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  return {
    text: `${text.slice(0, from)}~!${text.slice(from, to)}!~${text.slice(to)}`,
    cursor: from === to ? from + 2 : to + 4,
  };
}
