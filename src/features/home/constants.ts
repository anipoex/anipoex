import type { SearchParams } from "@/features/manga/utils/search-params";

export type SectionId =
  | "continue"
  | "reading"
  | "trending"
  | "because"
  | "genres"
  | "following"
  | "releasing"
  | "new"
  | "top"
  | "manhwa"
  | "planning"
  | "global";

export type Preset = "balanced" | "discover" | "personal";

export const SECTION_IDS: SectionId[] = [
  "continue",
  "reading",
  "trending",
  "because",
  "genres",
  "following",
  "releasing",
  "new",
  "top",
  "manhwa",
  "planning",
  "global",
];

export const PRESETS: Record<Preset, SectionId[]> = {
  balanced: [
    "continue",
    "reading",
    "trending",
    "because",
    "genres",
    "following",
    "releasing",
    "new",
  ],
  discover: [
    "trending",
    "releasing",
    "genres",
    "new",
    "top",
    "manhwa",
    "global",
  ],
  personal: [
    "continue",
    "reading",
    "because",
    "planning",
    "following",
    "trending",
  ],
};

export const SECTIONS: Record<
  SectionId,
  {
    title: string;
    kind:
      | "continue"
      | "reading"
      | "hero"
      | "rail"
      | "read-next"
      | "genres"
      | "activity";
    params?: SearchParams;
    /** Its cards show AniList's score, rank and members, not the viewer's. */
    community?: boolean;
  }
> = {
  continue: { title: "Continue reading", kind: "continue" },
  reading: { title: "Your reading", kind: "reading" },
  trending: {
    title: "Trending now",
    kind: "hero",
    params: { sort: "trending" },
  },
  because: { title: "Read next", kind: "read-next" },
  genres: { title: "Browse by genre", kind: "genres" },
  following: { title: "Following", kind: "activity" },
  releasing: {
    title: "Popular releasing",
    kind: "rail",
    params: { status: "releasing", sort: "popularity" },
    community: true,
  },
  new: {
    title: "New this year",
    kind: "rail",
    params: { year: new Date().getFullYear(), sort: "popularity" },
    community: true,
  },
  top: {
    title: "Top rated",
    kind: "rail",
    params: { sort: "score" },
    community: true,
  },
  manhwa: {
    title: "Manhwa",
    kind: "rail",
    params: { country: "KR", sort: "popularity" },
    community: true,
  },
  planning: { title: "From your Planning", kind: "rail" },
  global: { title: "Reading now on AniList", kind: "activity" },
};

export const PRESET_LABELS: Record<Preset | "custom", string> = {
  balanced: "Balanced",
  discover: "Discover",
  personal: "Personal",
  custom: "Custom",
};

/** What each preset puts on Home, for the layout editor. */
export const PRESET_NOTES: Record<Preset | "custom", string> = {
  balanced: "Your reading first, then the catalog.",
  discover: "Only the catalog: trends, genres and new releases.",
  personal: "Your list first; Trending goes last.",
  custom: "You changed the sections or their order.",
};

/** Sections that read the user's AniList account. */
export const ACCOUNT_SECTIONS: SectionId[] = [
  "continue",
  "reading",
  "because",
  "following",
  "planning",
];
