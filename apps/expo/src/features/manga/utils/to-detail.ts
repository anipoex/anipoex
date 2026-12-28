import type { DeepPartial } from "@apollo/client/utilities";
import type { LocalManga } from "@/features/local-catalog/utils/to-manga";
import { MediaFormat } from "@/graphql/types.generated";
import type {
  MangaDetailFragment,
  MangaTrackingFragment,
} from "../graphql/manga-fragments.generated";
import { type MangaKey, mangaKey } from "./manga-key";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#039": "'",
};

/**
 * AniList descriptions are light HTML (`<br>`, `<i>`, `<b>`, entities), so
 * stripping beats a renderer; anything richer degrades to plain text.
 */
function toPlainText(html: string | null | undefined) {
  return html
    ?.replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(
      /&(amp|lt|gt|quot|#039);/g,
      (match, name) => ENTITIES[name] ?? match,
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** By role, not first in the list: some titles bill the artist first. */
function toAuthor(staff: DeepPartial<MangaDetailFragment>["staff"]) {
  const edges = staff?.edges?.filter((edge) => edge?.node?.name?.full) ?? [];
  const story = edges.find((edge) => /story/i.test(edge?.role ?? ""));

  return (story ?? edges[0])?.node?.name?.full;
}

/** Nothing for an unknown id (empty media) or a media without a title. */
export function toDetail(
  id: number,
  media: DeepPartial<MangaDetailFragment> | null | undefined,
) {
  if (!media?.title) return undefined;

  const { staff, description, ...rest } = media;

  return {
    ...rest,
    id,
    key: mangaKey("anilist", id) as MangaKey,
    /** From the local catalog gist: AniList's parts don't apply. */
    local: false,
    /** The catalog's own page; AniList's is built from the id. */
    siteUrl: undefined as string | undefined,
    description: toPlainText(description),
    author: toAuthor(staff),
  };
}

export type MangaDetail = NonNullable<ReturnType<typeof toDetail>>;

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;
const date = (v: unknown) => {
  const d = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { year: num(d.year), month: num(d.month), day: num(d.day) };
};

/** A local manga's detail, from the catalog: the gist keeps AniList's shape. */
export function toLocalDetail(manga: LocalManga): MangaDetail {
  const { entry, media } = manga;
  const tracking = media.mediaListEntry && {
    ...media.mediaListEntry,
    score: manga.fields.score ?? 0,
    customLists: Object.fromEntries(manga.lists.map((name) => [name, true])),
  };
  return {
    ...media,
    key: manga.key,
    local: true,
    siteUrl: str(entry.siteUrl),
    description: toPlainText(str(entry.description)),
    format: Object.values(MediaFormat).find((f) => f === entry.format),
    countryOfOrigin: str(entry.countryOfOrigin),
    bannerImage: str(entry.bannerImage),
    startDate: date(entry.startDate),
    endDate: date(entry.endDate),
    mediaListEntry: tracking as MangaDetail["mediaListEntry"] &
      Partial<MangaTrackingFragment>,
    author: undefined,
  } as MangaDetail;
}
