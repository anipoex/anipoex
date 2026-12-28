import type { MangaKey } from "@/features/manga/utils/manga-key";

/**
 * The manga a detail should show instead of `key`: a local manga that holds
 * the series. Its own entry, or no holder, keeps the detail where it is.
 */
export const heldBy = (key: MangaKey, holder: { key: MangaKey } | undefined) =>
  holder && holder.key !== key ? holder.key : undefined;
