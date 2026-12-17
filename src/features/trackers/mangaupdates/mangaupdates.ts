import { mangaupdates } from "../definitions";
import { trackerRequest } from "../utils/request";

/** A MangaUpdates series as anipoex keeps it: ids as strings, text plain. */
export interface Series {
  id: string;
  title: string;
  /** Its other titles. */
  synonyms: string[];
  cover: { large: string | null; medium: string | null };
  /** MangaUpdates' own type: Manga, Manhwa, Novel… */
  type: string | null;
  /** Unknown in a search's results, which leave it out. */
  completed: boolean | null;
  /** Its publishing status as MangaUpdates writes it, free text. */
  status: string | null;
  /** The latest chapter, as a total only once it's finished. */
  chapters: number | null;
  year: number | null;
  genres: string[];
  description: string | null;
  /** Its page on MangaUpdates, for the credit link. */
  url: string;
}

/** What `GET /series/{id}` and a search hit's `record` send, in part. */
interface RawSeries {
  series_id?: number;
  title?: string;
  url?: string;
  associated?: { title?: string }[];
  description?: string;
  image?: { url?: { original?: string; thumb?: string } };
  type?: string;
  year?: string;
  genres?: { genre?: string }[];
  status?: string;
  completed?: boolean;
  latest_chapter?: number;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

/** MangaUpdates writes its descriptions in HTML, with markdown's emphasis. */
export function plainText(html: string | undefined) {
  if (!html) return null;
  const plain = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "$1")
    .replace(/(^|[\s(])\*(\S(?:.*?\S)?)\*(?=[\s.,;:!?)]|$)/gm, "$1$2")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return plain || null;
}

export function toSeries(raw: RawSeries): Series | null {
  const title = text(raw.title);
  if (raw.series_id == null || !title) return null;
  const year = Number.parseInt(raw.year ?? "", 10);
  return {
    // Ids pass 2^32; JSON numbers keep them exact up to 2^53.
    id: String(raw.series_id),
    title,
    synonyms: (raw.associated ?? []).flatMap((a) => text(a.title) ?? []),
    cover: {
      large: text(raw.image?.url?.original),
      medium: text(raw.image?.url?.thumb),
    },
    type: text(raw.type),
    completed: typeof raw.completed === "boolean" ? raw.completed : null,
    status: text(raw.status),
    chapters: raw.completed && raw.latest_chapter ? raw.latest_chapter : null,
    year: Number.isFinite(year) ? year : null,
    genres: (raw.genres ?? []).flatMap((g) => text(g.genre) ?? []),
    description: plainText(raw.description),
    url: text(raw.url) ?? mangaupdates.mangaUrl(raw.series_id),
  };
}

export interface SeriesPage {
  series: Series[];
  hasNextPage: boolean;
}

const PER_PAGE = 25;

/** Series whose title or another title matches `query`. */
export async function searchSeries(
  query: string,
  page = 1,
  fetchFn?: typeof fetch,
): Promise<SeriesPage> {
  const res = await trackerRequest<{
    total_hits?: number;
    results?: { record?: RawSeries }[];
  }>(
    mangaupdates,
    "/series/search",
    {
      method: "POST",
      body: { search: query, stype: "title", page, perpage: PER_PAGE },
    },
    fetchFn,
  );
  const series = (res.results ?? []).flatMap((r) =>
    r.record ? (toSeries(r.record) ?? []) : [],
  );
  return { series, hasNextPage: page * PER_PAGE < (res.total_hits ?? 0) };
}

export async function getSeries(
  id: string,
  fetchFn?: typeof fetch,
): Promise<Series | null> {
  if (!/^\d+$/.test(id)) throw new Error(`Not a MangaUpdates id: ${id}`);
  const raw = await trackerRequest<RawSeries>(
    mangaupdates,
    `/series/${id}`,
    {},
    fetchFn,
  );
  return toSeries(raw);
}
