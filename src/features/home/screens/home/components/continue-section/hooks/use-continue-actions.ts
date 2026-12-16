import { useRouter } from "expo-router";
import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { readerHref } from "@/features/manga/utils/source-list-href";

/**
 * A tap continues, or opens the manga's page without a chapter (its list not
 * fetched here yet); the menu offers both, and `icon` marks what a tap does.
 */
export function useContinueActions(
  mangaId: number,
  chapterId: string | undefined,
  chapterNumber: number | undefined,
) {
  const router = useRouter();
  const details = () => router.push(mangaHref(mangaKey("anilist", mangaId)));
  const detailsItem: MenuItem = {
    label: "Open details",
    icon: Icons.info,
    onPress: details,
  };
  if (chapterId === undefined)
    return { open: details, icon: Icons.info, menu: [detailsItem] };
  const read = () =>
    router.push(readerHref(mangaKey("anilist", mangaId), chapterId));
  const menu: MenuItem[] = [
    {
      label: `Continue chapter ${chapterNumber}`,
      icon: Icons.play,
      onPress: read,
    },
    detailsItem,
  ];
  return { open: read, icon: Icons.play, menu };
}
