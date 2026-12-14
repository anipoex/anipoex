import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import { DELETED_TEXT } from "@/features/manga/utils/thread-edits";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { blocksOf, linksOf, plainText } from "@/features/manga/utils/threads";
import { copyText } from "@/utils/copy-url";
import { openExternal } from "@/utils/open-external";
import type { CommentActions } from "../components/comment-item";

/**
 * What the viewer may do to a comment: no reply when locked, edits and
 * deletes on their own comments, and a delete of their own thread from its post.
 */
export function writeAccess(
  node: ThreadNode,
  actions: CommentActions | undefined,
  me: number | undefined,
  locked: boolean,
) {
  const open = !!actions && !locked && !node.isLocked;
  const mine =
    open && node.id > 0 && node.user.id === me && node.comment !== DELETED_TEXT;
  const ownThread = !!actions && node.id < 0 && node.user.id === me;
  return { canReply: open, mine, ownThread };
}

/** A comment's actions; native text can't take a tap, so its links are here. */
export function commentMenu(
  node: ThreadNode,
  revealed: boolean,
  actions?: CommentActions,
  { canReply = false, mine = false, ownThread = false } = {},
): MenuItem[] {
  const blocks = blocksOf(node.comment);
  const urls = [
    ...new Map(
      linksOf(blocks, revealed).map((link) => [link.url, link]),
    ).values(),
  ];
  const counts = { image: 0, link: 0 };
  const opens = urls.map((link) => {
    const n = ++counts[link.kind];
    const name = link.kind === "image" ? "Open image" : "Open link";
    return {
      label: n > 1 ? `${name} ${n}` : name,
      icon: Icons.openExternal,
      onPress: () => openExternal(link.url),
    };
  });
  return [
    ...(actions && canReply
      ? [
          {
            label: "Reply",
            icon: Icons.reply,
            onPress: () => actions.reply(node),
          },
        ]
      : []),
    ...(actions
      ? [
          {
            label: node.isLiked ? "Unlike" : "Like",
            icon: Icons.thumbUp,
            onPress: () => actions.like(node),
          },
        ]
      : []),
    {
      label: "Copy text",
      icon: Icons.copy,
      onPress: () => copyText(plainText(blocks, revealed)),
    },
    ...opens,
    ...(node.siteUrl
      ? [
          {
            label: "Open on AniList",
            icon: Icons.openExternal,
            onPress: () => node.siteUrl && openExternal(node.siteUrl),
          },
        ]
      : []),
    ...(actions && mine
      ? [
          {
            label: "Edit",
            icon: Icons.edit,
            onPress: () => actions.edit(node),
          },
          {
            label: "Delete",
            icon: Icons.trash,
            destructive: true,
            onPress: () => actions.remove(node),
            onPressMode: "dialog" as const,
            dialogConfig: {
              title: "Delete this comment?",
              confirmLabel: "Delete",
            },
          },
        ]
      : []),
    ...(actions && ownThread
      ? [
          {
            label: "Delete thread",
            icon: Icons.trash,
            destructive: true,
            onPress: () => actions.remove(node),
            onPressMode: "dialog" as const,
            dialogConfig: {
              title: "Delete this thread?",
              confirmLabel: "Delete",
            },
          },
        ]
      : []),
  ];
}
