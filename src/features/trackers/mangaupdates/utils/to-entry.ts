import type { CatalogEntry } from "@/features/local-catalog/utils/files";
import { MediaFormat, MediaStatus } from "@/graphql/types.generated";
import { mangaupdates } from "../../definitions";
import type { Series } from "../mangaupdates";

const COUNTRIES: Record<string, string> = {
  Manga: "JP",
  Manhwa: "KR",
  Manhua: "CN",
};

/**
 * A MangaUpdates series in AniList's media shape, as the catalog keeps its
 * own manga, so every screen reads a tracked manga as it reads a local one.
 */
export function seriesEntry(series: Series): CatalogEntry {
  return {
    id: Number(series.id),
    title: { userPreferred: series.title, english: series.title },
    synonyms: series.synonyms,
    coverImage: {
      extraLarge: series.cover.large,
      large: series.cover.large,
      medium: series.cover.medium ?? series.cover.large,
    },
    format: series.type === "Novel" ? MediaFormat.Novel : MediaFormat.Manga,
    countryOfOrigin: series.type ? (COUNTRIES[series.type] ?? null) : null,
    status:
      series.completed == null
        ? null
        : series.completed
          ? MediaStatus.Finished
          : MediaStatus.Releasing,
    chapters: series.chapters,
    genres: series.genres,
    description: series.description,
    startDate: { year: series.year, month: null, day: null },
    siteUrl: series.url,
  };
}

/** What a tracked manga shows until its series is read once. */
export const placeholderEntry = (id: string): CatalogEntry => ({
  id: Number(id),
  title: { userPreferred: `${mangaupdates.name} ${id}` },
});
