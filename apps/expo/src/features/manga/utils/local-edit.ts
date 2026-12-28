import type { LocalManga } from "@/features/local-catalog/utils/to-manga";
import type { MangaTracking } from "@/features/manga/hooks/use-tracking-entry";
import type { ScoreFormat } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { localCatalog } from "./catalog";
import type { MangaKey } from "./manga-key";
import { fromHundred } from "./score-scale";
import {
  type TrackingForm,
  toSaveVariables,
  toTrackingForm,
} from "./tracking-form";

/** A local manga's entry with its score in the viewer's format. */
export const viewerTracking = (
  tracking: LocalManga["tracking"],
  format: ScoreFormat | null | undefined,
): MangaTracking => ({
  ...tracking,
  score: fromHundred(tracking.score ?? 0, format),
});

/** A local manga's status and lists, as select mode reads them. */
export function localMembership(key: MangaKey) {
  const local = localCatalog.entry(key);
  return {
    status: local?.tracking.status ?? undefined,
    lists: local?.lists ?? [],
  };
}

/**
 * Saves `edit` of a local manga's entry, as the tracking sheet would: false
 * when nothing changed.
 */
export async function editLocal(
  key: MangaKey,
  edit: (form: TrackingForm, total: number | null | undefined) => TrackingForm,
  options?: { quiet?: boolean },
) {
  const local = localCatalog.entry(key);
  if (!local) return false;
  const format = session$.user.peek()?.scoreFormat;
  const before = toTrackingForm(viewerTracking(local.tracking, format));
  const after = edit(before, local.media.chapters);
  if (JSON.stringify(after) === JSON.stringify(before)) return false;
  await localCatalog.saveProgress(
    key,
    toSaveVariables(before, after, { mediaId: local.media.id }),
    options,
  );
  return true;
}
