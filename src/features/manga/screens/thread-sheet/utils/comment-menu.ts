import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { blocksOf, linksOf, plainText } from "@/features/manga/utils/threads";
import { copyText } from "@/utils/copy-url";
import { openExternal } from "@/utils/open-external";

/** A comment's actions; native text can't take a tap, so its links are here. */
export function commentMenu(node: ThreadNode, revealed: boolean): MenuItem[] {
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
  ];
}
