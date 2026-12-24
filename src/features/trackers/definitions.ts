import type { MangaSource } from "@/features/manga/utils/manga-key";
import { ANILIST_LOGO, MANGAUPDATES_LOGO } from "./logos";
import type { TrackerId } from "./tracker";

/**
 * A tracking site anipoex talks to: the one place its addresses and limits
 * live. Pure data, so the desktop main process's tests can read it too.
 */
export interface TrackerDefinition {
  id: MangaSource;
  name: string;
  /** Base of its API; every request starts here. */
  api: string;
  /** Its website, for links back to it. */
  site: string;
  /** A manga's page on its website. */
  mangaUrl(id: string | number): string;
  /** Least time between two requests, when the site asks for one. */
  minIntervalMs?: number;
  /** It refuses browser pages: desktop asks through its main process. */
  noBrowser?: boolean;
  /** Its small mark, drawn beside its name at an icon's size. */
  logo?: { uri: string };
}

const ANILIST_SITE = "https://anilist.co";
const MANGAUPDATES_SITE = "https://www.mangaupdates.com";

export const anilist: TrackerDefinition = {
  id: "anilist",
  name: "AniList",
  api: process.env.EXPO_PUBLIC_ANILIST_GRAPHQL_URL ?? "",
  site: ANILIST_SITE,
  mangaUrl: (id) => new URL(`manga/${id}`, `${ANILIST_SITE}/`).href,
  logo: ANILIST_LOGO,
};

/** Docs and acceptable use: https://api.mangaupdates.com/ */
export const mangaupdates: TrackerDefinition & { id: "mangaupdates" } = {
  id: "mangaupdates",
  name: "MangaUpdates",
  api: "https://api.mangaupdates.com/v1",
  site: MANGAUPDATES_SITE,
  // Its pages take the API's id in base 36.
  mangaUrl: (id) => `${MANGAUPDATES_SITE}/series/${BigInt(id).toString(36)}`,
  // Search allows about 2 a second per client.
  minIntervalMs: 600,
  noBrowser: true,
  logo: MANGAUPDATES_LOGO,
};

/** The sites besides AniList: a save goes to them too. */
export const PARALLEL: (TrackerDefinition & { id: TrackerId })[] = [
  mangaupdates,
];

export const TRACKERS = [anilist, ...PARALLEL];
