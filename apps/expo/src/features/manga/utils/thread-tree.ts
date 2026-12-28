/** A comment with its replies, checked from AniList's untyped `childComments`. */
export interface ThreadNode {
  id: number;
  comment: string;
  createdAt: number;
  likeCount: number;
  isLiked: boolean;
  isLocked: boolean;
  siteUrl?: string;
  user: { id: number; name: string; avatar?: string };
  replies: ThreadNode[];
}

export type ThreadRow =
  | {
      kind: "comment";
      id: number;
      node: ThreadNode;
      indent: number;
      /** Who it answers, when the indent can't show it (past `MAX_INDENT`). */
      replyTo?: string;
      /** Who it answers, for screen readers: lines aren't read. */
      parent?: string;
      /** Per indent level left of the row: whether that level's line goes on below it. */
      guides: boolean[];
      /** The last row at its indent before its level's line ends. */
      last: boolean;
    }
  | {
      kind: "more";
      id: string;
      rootId: number;
      /** Replies the fold hides, or hid once open. */
      count: number;
      /** Unfolded: it stays where it was, now folding them back. */
      open: boolean;
      indent: number;
      guides: boolean[];
      last: boolean;
    };

export const MAX_INDENT = 2;
/** Replies a folded comment shows before "View N more replies". */
export const FOLDED_REPLIES = 2;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function toNode(value: unknown): ThreadNode | undefined {
  if (!isRecord(value) || !isRecord(value.user)) return;
  const { id, comment, user } = value;
  if (typeof id !== "number" || typeof comment !== "string") return;
  if (typeof user.id !== "number" || typeof user.name !== "string") return;
  const avatar = isRecord(user.avatar) ? user.avatar.medium : undefined;
  return {
    id,
    comment,
    createdAt: typeof value.createdAt === "number" ? value.createdAt : 0,
    likeCount: typeof value.likeCount === "number" ? value.likeCount : 0,
    isLiked: value.isLiked === true,
    isLocked: value.isLocked === true,
    siteUrl: typeof value.siteUrl === "string" ? value.siteUrl : undefined,
    user: {
      id: user.id,
      name: user.name,
      avatar: typeof avatar === "string" ? avatar : undefined,
    },
    replies: parseThreadTree(value.childComments),
  };
}

/**
 * Comments and their replies from AniList, top-level or `childComments` alike.
 * A comment without an id, author or text is dropped with its replies.
 */
export function parseThreadTree(comments: unknown): ThreadNode[] {
  if (!Array.isArray(comments)) return [];
  return comments.map(toNode).filter((node) => node !== undefined);
}

const countReplies = (node: ThreadNode): number =>
  node.replies.reduce((n, reply) => n + 1 + countReplies(reply), 0);

type Draft =
  | Omit<Extract<ThreadRow, { kind: "comment" }>, "guides" | "last">
  | Omit<Extract<ThreadRow, { kind: "more" }>, "guides" | "last">;

/** One root's rows in reading order, folded to its first replies. */
function rootRows(root: ThreadNode, unfolded: boolean): ThreadRow[] {
  const rows: Draft[] = [];
  const visit = (node: ThreadNode, depth: number, parent?: ThreadNode) => {
    rows.push({
      kind: "comment",
      id: node.id,
      node,
      indent: Math.min(depth, MAX_INDENT),
      replyTo: depth > MAX_INDENT ? parent?.user.name : undefined,
      parent: parent?.user.name,
    });
    for (const reply of node.replies) visit(reply, depth + 1, node);
  };
  visit(root, 0);
  const shown = 1 + FOLDED_REPLIES;
  // "View 1 more reply" would take the room of the reply itself.
  if (rows.length <= shown + 1) return withGuides(rows);
  const fold = {
    kind: "more" as const,
    id: `more-${root.id}`,
    rootId: root.id,
    count: countReplies(root) - FOLDED_REPLIES,
  };
  if (!unfolded)
    return withGuides([
      ...rows.slice(0, shown),
      { ...fold, open: false, indent: 1 },
    ]);
  // Lines come from the replies alone; the open fold carries the next reply's
  // lines and the one into it, at its indent so they stay left of its label.
  const all = withGuides(rows);
  const { indent } = all[shown];
  return [
    ...all.slice(0, shown),
    {
      ...fold,
      open: true,
      indent,
      guides: all[shown].guides.map((on, level) => on || level === indent - 1),
      last: false,
    },
    ...all.slice(shown),
  ];
}

/** A level's line runs on to the next row one indent in, unless a row at or
 * left of that level comes first. */
function withGuides(rows: Draft[]): ThreadRow[] {
  return rows.map((row, i) => {
    const guides = Array.from({ length: row.indent }, () => false);
    let last = true;
    for (let j = i + 1; j < rows.length; j++) {
      const { indent } = rows[j];
      if (indent < row.indent) break;
      if (indent === row.indent) {
        last = false;
        break;
      }
    }
    for (let level = 0; level < row.indent; level++) {
      for (let j = i + 1; j < rows.length; j++) {
        const { indent } = rows[j];
        if (indent <= level) break;
        if (indent === level + 1) {
          guides[level] = true;
          break;
        }
      }
    }
    return { ...row, guides, last };
  });
}

/**
 * The list rows for `roots`: one per comment and reply, depth-first, with a
 * "more" row after a long root's first replies. `isUnfolded` takes a root's id.
 */
export function flattenThread(
  roots: ThreadNode[],
  isUnfolded: (rootId: number) => boolean,
): ThreadRow[] {
  return roots.flatMap((root) => rootRows(root, isUnfolded(root.id)));
}
