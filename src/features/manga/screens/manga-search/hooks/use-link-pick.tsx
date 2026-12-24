import { useNavigation } from "expo-router";
import { useCallback } from "react";
import { toast } from "@/components/ui/toast";
import { useLinkChoice } from "@/features/manga/hooks/use-link-choice";
import { keyParts } from "@/features/manga/utils/manga-key";
import type { SearchParams } from "@/features/manga/utils/search-params";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { trackerOf, trackers } from "@/features/trackers/registry";

/** Links `link` to the pressed result, then leaves the search. */
export function useLinkPick({ link, source }: SearchParams) {
  const navigation = useNavigation();
  // With no link there's nothing to pick, whichever tracker it is.
  const tracker = source ? trackerOf(source) : trackers[0];
  const { choose, dialog } = useLinkChoice(tracker, link, {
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
