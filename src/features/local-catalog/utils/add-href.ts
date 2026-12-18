import type { Href } from "expo-router";
import { type MangaKey, mangaHref } from "@/features/manga/utils/manga-key";
import type { ListKey } from "@/features/manga/utils/parse-list";

/** The add sheet: `title` fills its field, `list` files the manga there. */
export function addMangaHref({
  title,
  list,
}: {
  title?: string;
  list?: ListKey;
} = {}) {
  const query = new URLSearchParams({
    ...(title && { title }),
    ...(list && { list }),
  }).toString();
  return `/manga/add${query ? `?${query}` : ""}` as Href;
}

/** A manga just added: its detail, with the tracking sheet open. */
export const trackHref = (key: MangaKey) => `${mangaHref(key)}?track=1` as Href;
