import type { ImageRequireSource } from "react-native";
import type { MangaSource } from "@/features/manga/utils/manga-key";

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
  logo?: ImageRequireSource;
}

const ANILIST_SITE = "https://anilist.co";
const MANGAUPDATES_SITE = "https://www.mangaupdates.com";

export const anilist: TrackerDefinition = {
  id: "anilist",
  name: "AniList",
  api: process.env.EXPO_PUBLIC_ANILIST_GRAPHQL_URL ?? "",
  site: ANILIST_SITE,
  mangaUrl: (id) => new URL(`manga/${id}`, `${ANILIST_SITE}/`).href,
};

/** Docs and acceptable use: https://api.mangaupdates.com/ */
export const mangaupdates: TrackerDefinition = {
  id: "mangaupdates",
  name: "MangaUpdates",
  api: "https://api.mangaupdates.com/v1",
  site: MANGAUPDATES_SITE,
  mangaUrl: (id) =>
    `${MANGAUPDATES_SITE}/series.html?id=${encodeURIComponent(id)}`,
  // Search allows about 2 a second per client.
  minIntervalMs: 600,
  noBrowser: true,
  logo: require("@/assets/images/trackers/mangaupdates.png"),
};

export const TRACKERS = [anilist, mangaupdates];
