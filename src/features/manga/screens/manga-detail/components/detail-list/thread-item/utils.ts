import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import type { ThreadSummary } from "@/features/manga/utils/threads";
import { openExternal } from "@/utils/open-external";

/** Open on AniList, the row's one secondary action while threads are read-only. */
export const threadMenu = ({ url }: ThreadSummary): MenuItem[] =>
  url
    ? [
        {
          label: "Open on AniList",
          icon: Icons.openExternal,
          onPress: () => openExternal(url),
        },
      ]
    : [];
