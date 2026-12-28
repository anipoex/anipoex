import type { MangaDetail } from "@/features/manga/utils/to-detail";

/** What a chapter row reads its read state from: AniList's entry, or the gist's. */
export const readFrom = (manga: MangaDetail) =>
  manga.local
    ? { entryId: undefined, localProgress: manga.mediaListEntry?.progress ?? 0 }
    : { entryId: manga.mediaListEntry?.id, localProgress: undefined };
