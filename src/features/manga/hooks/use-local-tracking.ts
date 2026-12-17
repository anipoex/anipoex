import { useValue } from "@legendapp/state/react";
import { session$ } from "@/state/session";
import { localCatalog } from "../utils/catalog";
import type { MangaKey } from "../utils/manga-key";
import { fromHundred } from "../utils/score-scale";
import type { MangaTracking } from "./use-tracking-entry";

/**
 * A local manga's entry as the tracking sheet and the reader edit it, there
 * with no status too, its score in the viewer's format; undefined otherwise.
 */
export function useLocalTracking(key: MangaKey | null | undefined) {
  const local = useValue(() =>
    key ? localCatalog.entry(key)?.tracking : undefined,
  );
  const format = useValue(() => session$.user.get()?.scoreFormat);
  const tracking: MangaTracking | undefined = local && {
    ...local,
    score: fromHundred(local.score ?? 0, format),
  };
  return tracking;
}
