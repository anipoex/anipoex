import { useNavigation } from "expo-router";
import { useCallback } from "react";
import { toast } from "@/components/ui/toast";
import { useLinkChoice } from "@/features/manga/hooks/use-link-choice";
import { keyParts, type MangaKey } from "@/features/manga/utils/manga-key";
import type { MangaEntry } from "@/features/manga/utils/to-entries";

/** Links `link` to the pressed result, then leaves the search. */
export function useLinkPick(link: MangaKey | undefined) {
  const navigation = useNavigation();
  const { choose, dialog } = useLinkChoice(link, {
    onStart: toast,
    onError: toast.error,
    onLinked: () => {
      if (navigation.isFocused()) navigation.goBack();
    },
  });
  const onPick = useCallback(
    (item: MangaEntry) => {
      if (item.key)
        void choose(keyParts(item.key).id, item.title?.userPreferred ?? "");
    },
    [choose],
  );

  return { onPick: link && onPick, dialog };
}
