import { useRouter } from "expo-router";
import { memo } from "react";
import { Icons } from "@/components/ui/icon";
import { ContextMenu, type MenuItem } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { MangaCard } from "@/features/manga/components/manga-card";
import { hideSequel, unhideSequel } from "@/features/manga/state/next-seasons";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import type { NewSeason } from "./hooks/use-new-seasons";

/** Hides the sequel's suggestion everywhere, with an Undo. */
function notInterested(id: number) {
  hideSequel(id);
  toast("Won't suggest it again", {
    action: { label: "Undo", onAction: () => unhideSequel(id) },
  });
}

/** A rail's card: the new chapters in its badge, the manga it follows below. */
export const SeasonItem = memo(function SeasonItem({
  id,
  title,
  cover,
  count,
  afterId,
  afterTitle,
  width,
}: Omit<NewSeason, "after"> & {
  afterId: number;
  afterTitle: string;
  /** Required in the native rails: the card's height comes from it. */
  width?: number;
}) {
  const router = useRouter();
  const label = `after ${afterTitle}`;
  const items: MenuItem[] = [
    {
      label: "Add to Planning",
      icon: Icons.add,
      onPress: () => void addToPlanning(id),
    },
    {
      label: `Open ${afterTitle}`,
      icon: Icons.chevronRight,
      onPress: () => router.push(mangaHref(mangaKey("anilist", afterId))),
    },
    {
      label: "Not interested",
      icon: Icons.close,
      onPress: () => notInterested(id),
    },
  ];

  return (
    <ContextMenu items={items}>
      <MangaCard
        style={width ? { width } : undefined}
        cover={cover}
        title={title}
        subtitle={label}
        titlePosition="below"
        unread={count}
        tilt
        accessibilityLabel={`${title}, new season ${label}, ${count} ${count === 1 ? "chapter" : "chapters"}`}
        testID={`new-season-${id}`}
        onPress={() => router.push(mangaHref(mangaKey("anilist", id)))}
      />
    </ContextMenu>
  );
});
