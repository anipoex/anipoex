import type { CatalogEntry } from "@/features/local-catalog/utils/files";
import { MediaFormat, MediaStatus } from "@/graphql/types.generated";
import type { Series } from "../tracker";

const COUNTRIES: Record<string, string> = {
  Manga: "JP",
  Manhwa: "KR",
  Manhua: "CN",
};

/**
 * A site's series in AniList's media shape, as the catalog keeps its
 * own manga, so every screen reads a tracked manga as it reads a local one.
 */
export function seriesEntry(series: Series): CatalogEntry {
  return {
    id: Number(series.id),
    // The site doesn't say which language its title is in.
    title: { userPreferred: series.title },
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
export const placeholderEntry = (site: string, id: string): CatalogEntry => ({
  id: Number(id),
  title: { userPreferred: `${site} ${id}` },
});
