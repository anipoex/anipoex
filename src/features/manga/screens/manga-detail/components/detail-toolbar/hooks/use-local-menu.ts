import { useValue } from "@legendapp/state/react";
import { router, useNavigation } from "expo-router";
import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import {
  cancelMany,
  downloadQueue$,
  queuedMangaKey,
} from "@/features/downloads/state/download-queue";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { editMangaHref } from "@/features/local-catalog/utils/add-href";
import type { Removed } from "@/features/local-catalog/utils/edit";
import { isLive } from "@/features/local-catalog/utils/files";
import { localCatalog } from "@/features/manga/utils/catalog";
import { keyParts, type MangaKey } from "@/features/manga/utils/manga-key";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import {
  REMOVAL_NOTE,
  removesSent,
} from "@/features/trackers/mangaupdates/state/sends";
import { failed } from "@/utils/haptics";

function remove(key: MangaKey, title: string, goBack: () => void) {
  let removed: Removed | undefined;
  try {
    removed = localCatalog.delete(key);
  } catch (error) {
    failed();
    toast.error((error as Error).message);
    return;
  }
  if (!removed) return;
  // Its downloads would run for a manga nobody can open; the files stay.
  cancelMany(
    Object.entries(downloadQueue$.peek())
      .filter(([, item]) => queuedMangaKey(item) === key)
      .map(([id]) => id),
  );
  goBack();
  toast(`Deleted “${title}”`, {
    action: {
      label: "Undo",
      onAction: () => {
        if (!localCatalog.restore(removed))
          toast.error("It was changed on another device since");
      },
    },
  });
}

/** Edit details and Delete, for a manga of the user's own catalog. */
export function useLocalMenu(manga: MangaDetail): MenuAction[] {
  const navigation = useNavigation();
  const key = manga.key;
  // Only a written row: one held until its first save has nothing to rewrite.
  const own = useValue(() => {
    if (!key || keyParts(key).source !== "local") return false;
    const id = Number(keyParts(key).id);
    const row = localCatalog$.docs
      .get()
      ?.catalog.manga.find((e) => e.id === id);
    return !!row && isLive(row);
  });
  const sent = useValue(() => !!key && removesSent(key));
  if (!own || !key) return [];
  const title = manga.title?.userPreferred ?? "this manga";
  return [
    {
      label: "Edit details",
      icon: Icons.edit,
      onPress: () => router.push(editMangaHref(key)),
    },
    {
      label: "Delete",
      icon: Icons.trash,
      destructive: true,
      onPress: () =>
        remove(key, title, () =>
          navigation.canGoBack()
            ? navigation.goBack()
            : router.replace("/manga"),
        ),
      onPressMode: "dialog",
      dialogConfig: {
        title: `Delete “${title}”?`,
        description: [
          "It leaves your lists and its progress goes, on every device that syncs this catalog.",
          sent && REMOVAL_NOTE,
        ]
          .filter(Boolean)
          .join(" "),
        confirmLabel: "Delete",
      },
    },
  ];
}
