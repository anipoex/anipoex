import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import type { ThreadNode } from "@/features/manga/utils/thread-tree";
import { blocksOf, linksOf } from "@/features/manga/utils/threads";
import { openExternal } from "@/utils/open-external";

/** Links and images can't be tapped inside native text: the row's menu opens them. */
export function commentMenu(node: ThreadNode, revealed: boolean): MenuItem[] {
  const urls = [
    ...new Map(
      linksOf(blocksOf(node.comment), revealed).map((link) => [link.url, link]),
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
