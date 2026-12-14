import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import {
  forumUrl,
  THREAD_SORTS,
  type ThreadSortKey,
} from "@/features/manga/utils/threads";
import { openExternal } from "@/utils/open-external";

const KEYS = Object.keys(THREAD_SORTS) as ThreadSortKey[];

/** The sorts, then the whole forum: an endless list has no end to hold it. */
export const discussionsMenu = (
  sortKey: ThreadSortKey,
  onSort: (key: ThreadSortKey) => void,
  mangaId: number,
): MenuItem[] => [
  {
    heading: "Sort",
    items: KEYS.map((key) => ({
      label: THREAD_SORTS[key].label,
      checked: key === sortKey,
      onPress: () => onSort(key),
    })),
  },
  {
    items: [
      {
        label: "Open the forum on AniList",
        icon: Icons.openExternal,
        onPress: () => openExternal(forumUrl(mangaId)),
      },
    ],
  },
];
