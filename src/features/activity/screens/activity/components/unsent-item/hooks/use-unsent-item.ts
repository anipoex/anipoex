import { useValue } from "@legendapp/state/react";
import { useMangaTitle } from "@/features/activity/hooks/use-manga-title";
import { sendItem } from "@/features/activity/utils/to-send";
import { unsentAction, unsentError } from "@/features/activity/utils/unsent";

/** The manga's cached title, why its change wasn't sent and what fixes it. */
export function useUnsentItem(id: string) {
  const error = useValue(() => unsentError(id));

  return {
    title: useMangaTitle(sendItem(id).key).title,
    error,
    action: unsentAction(id, error),
  };
}
