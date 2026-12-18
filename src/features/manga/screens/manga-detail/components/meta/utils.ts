import { PUBLICATION_STATUSES } from "@/features/manga/constants";
import { keyParts } from "@/features/manga/utils/manga-key";
import { normalizeTitle } from "@/features/manga/utils/source-match";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { TRACKERS } from "@/features/trackers/definitions";
import { MediaFormat, MediaStatus } from "@/graphql/types.generated";

const COUNTRIES: Partial<Record<string, { name: string; kind: string }>> = {
  JP: { name: "Japan", kind: "Manga" },
  KR: { name: "South Korea", kind: "Manhwa" },
  CN: { name: "China", kind: "Manhua" },
  TW: { name: "Taiwan", kind: "Manhua" },
};

/** What it is, "Manhwa" or "Light novel", and the country it's from. */
export function origin(manga: Pick<MangaDetail, "format" | "countryOfOrigin">) {
  const country = COUNTRIES[String(manga.countryOfOrigin)];
  const kind =
    manga.format === MediaFormat.Novel
      ? "Light novel"
      : manga.format === MediaFormat.OneShot
        ? "One shot"
        : (country?.kind ??
          (manga.format === MediaFormat.Manga ? "Manga" : undefined));
  return { kind, country: country?.name };
}

export interface TitleRow {
  /** Which title it is: "Romaji", "Native", "Also known as". */
  label: string;
  title: string;
}

const TITLE_FIELDS = [
  ["english", "English"],
  ["romaji", "Romaji"],
  ["native", "Native"],
] as const;

/**
 * Every title once, the preferred one first under the name of the field it
 * is, then AniList's other titles and its synonyms.
 */
export function titleRows({
  title,
  synonyms,
}: Pick<MangaDetail, "title" | "synonyms">) {
  const rows: TitleRow[] = [];
  const seen = new Set<string>();
  const add = (label: string, text: string | null | undefined) => {
    const key = text && normalizeTitle(text);
    if (!text || !key || seen.has(key)) return;
    seen.add(key);
    rows.push({ label, title: text });
  };
  const preferred = title?.userPreferred;
  add(
    TITLE_FIELDS.find(([field]) => title?.[field] === preferred)?.[1] ??
      "Title",
    preferred,
  );
  for (const [field, label] of TITLE_FIELDS) add(label, title?.[field]);
  for (const synonym of synonyms ?? []) add("Also known as", synonym);
  return rows;
}

/** Text beside the cover: titles, publication status with year, origin. */
export function metaLines(manga: MangaDetail) {
  const state = [
    manga.status ? PUBLICATION_STATUSES[manga.status] : undefined,
    manga.status === MediaStatus.Finished
      ? manga.endDate?.year
      : manga.status === MediaStatus.Releasing
        ? manga.startDate?.year
        : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  const { kind, country } = origin(manga);
  return {
    titles: titleRows(manga),
    state,
    // Nothing else on the detail shows it isn't AniList's.
    source: manga.local ? sourceOf(manga) : undefined,
    kind,
    country,
  };
}

/** Where a manga not from AniList comes from: a tracking site, or Local. */
function sourceOf(manga: MangaDetail) {
  const source = manga.key && keyParts(manga.key).source;
  const tracker = TRACKERS.find((t) => t.id === source);
  return { name: tracker?.name ?? "Local", logo: tracker?.logo };
}
