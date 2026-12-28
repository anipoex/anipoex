import type { MangaSource } from "@/features/manga/utils/manga-key";
import type { MediaListStatus } from "@/graphql/types.generated";
import type { TrackerDefinition } from "./definitions";

/** A site saves also go to; AniList and the catalog are the main copies. */
export type TrackerId = Exclude<MangaSource, "anilist" | "local">;

/** A site's series as anipoex keeps it: ids as strings, text plain. */
export interface Series {
  id: string;
  title: string;
  /** Its other titles. */
  synonyms: string[];
  cover: { large: string | null; medium: string | null };
  /** Manga, Manhwa, Manhua or Novel; others read as Manga. */
  type: string | null;
  /** Null when a search's results leave it out. */
  completed: boolean | null;
  /** Its publishing status as the site writes it, free text. */
  status: string | null;
  /** The latest chapter, as a total only once it's finished. */
  chapters: number | null;
  year: number | null;
  genres: string[];
  description: string | null;
  /** Its page on the site, for the credit link. */
  url: string;
}

export interface SeriesPage {
  series: Series[];
  hasNextPage: boolean;
}

/** A series as the user's list on the site has it. */
export interface Listed {
  status: MediaListStatus;
  chapter: number;
}

/**
 * What anipoex asks of a tracking site; the account, the queue and the links
 * are shared (`state/`). A new site implements it and joins `registry.ts`.
 * @see https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/data/track/Tracker.kt
 */
export interface Tracker extends TrackerDefinition {
  id: TrackerId;

  /** Trades the password for a session; `name` as the site spells it. */
  signIn(
    username: string,
    password: string,
    fetchFn?: typeof fetch,
  ): Promise<{ token: string; name: string }>;
  /** Ends the session on the site. */
  signOut(token: string, fetchFn?: typeof fetch): Promise<unknown>;

  /** Series whose title or another title matches `query`. */
  search(query: string, page?: number): Promise<SeriesPage>;
  /** Null when the site has none by that id. */
  getSeries(id: string): Promise<Series | null>;

  /** Null when the series is in none of the user's lists. */
  read(token: string, series: string): Promise<Listed | null>;
  /** Puts the series on the user's list; `current` is what `read` gave. */
  save(
    token: string,
    series: string,
    next: Listed,
    current: Listed | null,
  ): Promise<void>;
  remove(token: string, series: string): Promise<void>;
  /** The user's score in the site's scale; 0 is none. */
  readScore(token: string, series: string): Promise<number>;
  saveScore(token: string, series: string, score: number): Promise<void>;

  /** The status the site keeps for `status`, when it has fewer. */
  statusFor(status: MediaListStatus): MediaListStatus;
  /** A score out of 100 in the site's scale, and back. */
  toScore(hundred: number): number;
  fromScore(score: number): number;
}
