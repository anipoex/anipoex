import { useRouter } from "expo-router";
import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";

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
  const details = () => router.push(`/manga/${mangaId}`);
  const detailsItem: MenuItem = {
    label: "Open details",
    icon: Icons.info,
    onPress: details,
  };
  if (chapterId === undefined)
    return { open: details, icon: Icons.info, menu: [detailsItem] };
  const read = () =>
    router.push({
      pathname: "/manga/[id]/reader",
      params: { id: mangaId, chapter: chapterId },
    });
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
