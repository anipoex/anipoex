import type { MangaDetail } from "../utils/to-detail";
import { useTrackingEntry } from "./use-tracking-entry";

/** Chapters read: AniList's entry, or a local manga's from the gist. */
export function useEntryProgress(
  manga: Pick<MangaDetail, "local" | "mediaListEntry"> | undefined,
) {
  // A local manga's entry id isn't AniList's: never read the cache by it.
  const cached = useTrackingEntry(
    manga?.local ? null : manga?.mediaListEntry?.id,
  );
  return (manga?.local ? manga.mediaListEntry : cached)?.progress ?? 0;
}
