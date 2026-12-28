import type { MangaSearchQuery } from "@/features/manga/graphql/manga-search.generated";
import { normalizeTitle } from "@/features/manga/utils/source-match";

type Hit = NonNullable<NonNullable<MangaSearchQuery["Page"]>["media"]>[number];

type Titles = (string | null | undefined)[];

/** Whether any of `own` is one of `titles`, case and punctuation aside. */
export function sameTitle(own: Titles, titles: Titles) {
  const wanted = new Set(titles.flatMap((t) => (t ? [normalizeTitle(t)] : [])));
  return own.some((t) => t && wanted.has(normalizeTitle(t)));
}

type Titled = {
  title?: {
    userPreferred?: string | null;
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  synonyms?: (string | null)[] | null;
};

/** Every title a manga goes by, for matching. */
export const titlesOf = ({ title, synonyms }: Titled): Titles => [
  title?.userPreferred,
  title?.english,
  title?.romaji,
  title?.native,
  ...(synonyms ?? []),
];

/**
 * AniList's top search hit when one of its titles or synonyms is one of
 * `titles`, case and punctuation aside; nothing otherwise.
 */
export function anilistTwin(hits: Hit[] | null | undefined, titles: Titles) {
  const top = hits?.[0];
  if (!top) return undefined;
  return sameTitle(titlesOf(top), titles) ? top : undefined;
}
