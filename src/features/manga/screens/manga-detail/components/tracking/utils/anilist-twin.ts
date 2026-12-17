import type { MangaSearchQuery } from "@/features/manga/graphql/manga-search.generated";
import { normalizeTitle } from "@/features/manga/utils/source-match";

type Hit = NonNullable<NonNullable<MangaSearchQuery["Page"]>["media"]>[number];

/**
 * AniList's top search hit when one of its titles or synonyms is one of
 * `titles`, case and punctuation aside; nothing otherwise.
 */
export function anilistTwin(
  hits: Hit[] | null | undefined,
  titles: (string | null | undefined)[],
) {
  const top = hits?.[0];
  if (!top) return undefined;
  const wanted = new Set(titles.flatMap((t) => (t ? [normalizeTitle(t)] : [])));
  const { userPreferred, english, romaji, native } = top.title ?? {};
  const own = [userPreferred, english, romaji, native, ...(top.synonyms ?? [])];
  return own.some((t) => t && wanted.has(normalizeTitle(t))) ? top : undefined;
}
