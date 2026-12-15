/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };

import type { TypedDocumentNode as DocumentNode } from "@graphql-typed-document-node/core";
import type * as Types from "@/graphql/types.generated";
/** The format the media was released in */
export type MediaFormat =
  /** Professionally published manga with more than one chapter */
  | "MANGA"
  /** Anime movies with a theatrical release */
  | "MOVIE"
  /** Short anime released as a music video */
  | "MUSIC"
  /** Written books released as a series of light novels */
  | "NOVEL"
  /** (Original Net Animation) Anime that have been originally released online or are only available through streaming services. */
  | "ONA"
  /** Manga with just one chapter */
  | "ONE_SHOT"
  /** (Original Video Animation) Anime that have been released directly on DVD/Blu-ray without originally going through a theatrical release or television broadcast */
  | "OVA"
  /** Special episodes that have been included in DVD/Blu-ray releases, picture dramas, pilots, etc */
  | "SPECIAL"
  /** Anime broadcast on television */
  | "TV"
  /** Anime which are under 15 minutes in length and broadcast on television */
  | "TV_SHORT";

/** Media list watching/reading status enum. */
export type MediaListStatus =
  /** Finished watching/reading */
  | "COMPLETED"
  /** Currently watching/reading */
  | "CURRENT"
  /** Stopped watching/reading before completing */
  | "DROPPED"
  /** Paused watching/reading */
  | "PAUSED"
  /** Planning to watch/read */
  | "PLANNING"
  /** Re-watching/reading */
  | "REPEATING";

/** The type of ranking */
export type MediaRankType =
  /** Ranking is based on the media's popularity */
  | "POPULAR"
  /** Ranking is based on the media's ratings/score */
  | "RATED";

/** Type of relation media has to its parent. */
export type MediaRelation =
  /** An adaption of this media into a different format */
  | "ADAPTATION"
  /** An alternative version of the same media */
  | "ALTERNATIVE"
  /** Shares at least 1 character */
  | "CHARACTER"
  /** Version 2 only. */
  | "COMPILATION"
  /** Version 2 only. */
  | "CONTAINS"
  /** Other */
  | "OTHER"
  /** The media a side story is from */
  | "PARENT"
  /** Released before the relation */
  | "PREQUEL"
  /** Version 3 only. The media is set in the same universe as another media */
  | "SAME_UNIVERSE"
  /** Released after the relation */
  | "SEQUEL"
  /** A side story of the parent media */
  | "SIDE_STORY"
  /** Version 2 only. The source material the media was adapted from */
  | "SOURCE"
  /** An alternative version of the media with a different primary focus */
  | "SPIN_OFF"
  /** A shortened and summarized version */
  | "SUMMARY";

/** The current releasing status of the media */
export type MediaStatus =
  /** Ended before the work could be finished */
  | "CANCELLED"
  /** Has completed and is no longer being released */
  | "FINISHED"
  /** Version 2 only. Is currently paused from releasing and will resume at a later date */
  | "HIATUS"
  /** To be released at a later date */
  | "NOT_YET_RELEASED"
  /** Currently releasing */
  | "RELEASING";

/** Media type enum, anime or manga. */
export type MediaType =
  /** Japanese Anime */
  | "ANIME"
  /** Asian comic */
  | "MANGA";

export type MangaTrackingFragment = {
  __typename: "MediaList";
  status: Types.MediaListStatus | null;
  progress: number | null;
  updatedAt: number | null;
  createdAt: number | null;
  repeat: number | null;
  score: number | null;
  notes: string | null;
  customLists: unknown;
  startedAt: {
    __typename: "FuzzyDate";
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  completedAt: {
    __typename: "FuzzyDate";
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
};

export type MangaBaseFragment = {
  __typename: "Media";
  synonyms: Array<string | null> | null;
  genres: Array<string | null> | null;
  status: Types.MediaStatus | null;
  chapters: number | null;
  title: {
    __typename: "MediaTitle";
    userPreferred: string | null;
    english: string | null;
    romaji: string | null;
    native: string | null;
  } | null;
  coverImage: {
    __typename: "MediaCoverImage";
    extraLarge: string | null;
    large: string | null;
    medium: string | null;
    color: string | null;
  } | null;
};

export type MangaStatsFragment = {
  __typename: "Media";
  weightedScore: number | null;
  popularity: number | null;
  rankings: Array<{
    __typename: "MediaRank";
    id: number;
    rank: number;
    type: Types.MediaRankType;
    allTime: boolean | null;
  } | null> | null;
};

export type MangaMediaFragment = {
  __typename: "Media";
  synonyms: Array<string | null> | null;
  genres: Array<string | null> | null;
  status: Types.MediaStatus | null;
  chapters: number | null;
  mediaListEntry: {
    __typename: "MediaList";
    id: number;
    status: Types.MediaListStatus | null;
    progress: number | null;
  } | null;
  title: {
    __typename: "MediaTitle";
    userPreferred: string | null;
    english: string | null;
    romaji: string | null;
    native: string | null;
  } | null;
  coverImage: {
    __typename: "MediaCoverImage";
    extraLarge: string | null;
    large: string | null;
    medium: string | null;
    color: string | null;
  } | null;
};

export type MangaDetailFragment = {
  __typename: "Media";
  description: string | null;
  format: Types.MediaFormat | null;
  countryOfOrigin: unknown;
  bannerImage: string | null;
  synonyms: Array<string | null> | null;
  genres: Array<string | null> | null;
  status: Types.MediaStatus | null;
  chapters: number | null;
  weightedScore: number | null;
  popularity: number | null;
  startDate: {
    __typename: "FuzzyDate";
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  endDate: {
    __typename: "FuzzyDate";
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  mediaListEntry: {
    __typename: "MediaList";
    id: number;
    status: Types.MediaListStatus | null;
    progress: number | null;
    updatedAt: number | null;
    createdAt: number | null;
    repeat: number | null;
    score: number | null;
    notes: string | null;
    customLists: unknown;
    startedAt: {
      __typename: "FuzzyDate";
      year: number | null;
      month: number | null;
      day: number | null;
    } | null;
    completedAt: {
      __typename: "FuzzyDate";
      year: number | null;
      month: number | null;
      day: number | null;
    } | null;
  } | null;
  staff: {
    __typename: "StaffConnection";
    edges: Array<{
      __typename: "StaffEdge";
      role: string | null;
      node: {
        __typename: "Staff";
        id: number;
        name: { __typename: "StaffName"; full: string | null } | null;
      } | null;
    } | null> | null;
  } | null;
  title: {
    __typename: "MediaTitle";
    userPreferred: string | null;
    english: string | null;
    romaji: string | null;
    native: string | null;
  } | null;
  coverImage: {
    __typename: "MediaCoverImage";
    extraLarge: string | null;
    large: string | null;
    medium: string | null;
    color: string | null;
  } | null;
  rankings: Array<{
    __typename: "MediaRank";
    id: number;
    rank: number;
    type: Types.MediaRankType;
    allTime: boolean | null;
  } | null> | null;
};

export type MangaCommunityFragment = {
  __typename: "Media";
  favourites: number | null;
  weightedScore: number | null;
  popularity: number | null;
  stats: {
    __typename: "MediaStats";
    statusDistribution: Array<{
      __typename: "StatusDistribution";
      status: Types.MediaListStatus | null;
      amount: number | null;
    } | null> | null;
  } | null;
  reviews: {
    __typename: "ReviewConnection";
    nodes: Array<{
      __typename: "Review";
      id: number;
      summary: string | null;
      score: number | null;
      rating: number | null;
      siteUrl: string | null;
      user: {
        __typename: "User";
        id: number;
        name: string;
        avatar: { __typename: "UserAvatar"; medium: string | null } | null;
      } | null;
    } | null> | null;
  } | null;
  rankings: Array<{
    __typename: "MediaRank";
    id: number;
    rank: number;
    type: Types.MediaRankType;
    allTime: boolean | null;
  } | null> | null;
};

export type MangaReviewFragment = {
  __typename: "Review";
  id: number;
  summary: string | null;
  score: number | null;
  rating: number | null;
  siteUrl: string | null;
  user: {
    __typename: "User";
    id: number;
    name: string;
    avatar: { __typename: "UserAvatar"; medium: string | null } | null;
  } | null;
};

export type MangaRecommendationsFragment = {
  __typename: "Media";
  recommendations: {
    __typename: "RecommendationConnection";
    nodes: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        format: Types.MediaFormat | null;
        countryOfOrigin: unknown;
        trending: number | null;
        favourites: number | null;
        volumes: number | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        startDate: {
          __typename: "FuzzyDate";
          year: number | null;
          month: number | null;
          day: number | null;
        } | null;
        mediaListEntry: {
          __typename: "MediaList";
          id: number;
          status: Types.MediaListStatus | null;
          progress: number | null;
        } | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
        } | null> | null;
        title: {
          __typename: "MediaTitle";
          userPreferred: string | null;
          english: string | null;
          romaji: string | null;
          native: string | null;
        } | null;
        coverImage: {
          __typename: "MediaCoverImage";
          extraLarge: string | null;
          large: string | null;
          medium: string | null;
          color: string | null;
        } | null;
      } | null;
    } | null> | null;
  } | null;
};

export type MangaPrequelsFragment = {
  __typename: "Media";
  relations: {
    __typename: "MediaConnection";
    edges: Array<{
      __typename: "MediaEdge";
      relationType: Types.MediaRelation | null;
      node: {
        __typename: "Media";
        id: number;
        type: Types.MediaType | null;
        format: Types.MediaFormat | null;
        chapters: number | null;
        status: Types.MediaStatus | null;
        synonyms: Array<string | null> | null;
        coverImage: {
          __typename: "MediaCoverImage";
          medium: string | null;
        } | null;
        title: {
          __typename: "MediaTitle";
          userPreferred: string | null;
          romaji: string | null;
          english: string | null;
          native: string | null;
        } | null;
        startDate: {
          __typename: "FuzzyDate";
          year: number | null;
          month: number | null;
          day: number | null;
        } | null;
        endDate: {
          __typename: "FuzzyDate";
          year: number | null;
          month: number | null;
          day: number | null;
        } | null;
      } | null;
    } | null> | null;
  } | null;
};

export const MangaBaseFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaBase" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "title" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "userPreferred" },
                },
                { kind: "Field", name: { kind: "Name", value: "english" } },
                { kind: "Field", name: { kind: "Name", value: "romaji" } },
                { kind: "Field", name: { kind: "Name", value: "native" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "synonyms" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "coverImage" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "extraLarge" } },
                { kind: "Field", name: { kind: "Name", value: "large" } },
                { kind: "Field", name: { kind: "Name", value: "medium" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "genres" } },
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "chapters" } },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaBaseFragment, unknown>;
export const MangaStatsFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaStats" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "weightedScore" } },
          { kind: "Field", name: { kind: "Name", value: "popularity" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "rankings" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "rank" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "allTime" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaStatsFragment, unknown>;
export const MangaTrackingFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaTracking" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "MediaList" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "progress" } },
          { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
          { kind: "Field", name: { kind: "Name", value: "createdAt" } },
          { kind: "Field", name: { kind: "Name", value: "repeat" } },
          { kind: "Field", name: { kind: "Name", value: "score" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "startedAt" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "completedAt" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "notes" } },
          { kind: "Field", name: { kind: "Name", value: "customLists" } },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaTrackingFragment, unknown>;
export const MangaDetailFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaDetail" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "FragmentSpread",
            name: { kind: "Name", value: "MangaBase" },
          },
          { kind: "Field", name: { kind: "Name", value: "description" } },
          { kind: "Field", name: { kind: "Name", value: "format" } },
          { kind: "Field", name: { kind: "Name", value: "countryOfOrigin" } },
          { kind: "Field", name: { kind: "Name", value: "bannerImage" } },
          {
            kind: "FragmentSpread",
            name: { kind: "Name", value: "MangaStats" },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "startDate" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "endDate" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "mediaListEntry" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                {
                  kind: "FragmentSpread",
                  name: { kind: "Name", value: "MangaTracking" },
                  directives: [
                    {
                      kind: "Directive",
                      name: { kind: "Name", value: "nonreactive" },
                    },
                  ],
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "staff" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "6" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "sort" },
                value: { kind: "EnumValue", value: "RELEVANCE" },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "role" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "name" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "full" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaBase" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "title" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "userPreferred" },
                },
                { kind: "Field", name: { kind: "Name", value: "english" } },
                { kind: "Field", name: { kind: "Name", value: "romaji" } },
                { kind: "Field", name: { kind: "Name", value: "native" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "synonyms" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "coverImage" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "extraLarge" } },
                { kind: "Field", name: { kind: "Name", value: "large" } },
                { kind: "Field", name: { kind: "Name", value: "medium" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "genres" } },
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "chapters" } },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaStats" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "weightedScore" } },
          { kind: "Field", name: { kind: "Name", value: "popularity" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "rankings" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "rank" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "allTime" } },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaTracking" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "MediaList" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "progress" } },
          { kind: "Field", name: { kind: "Name", value: "updatedAt" } },
          { kind: "Field", name: { kind: "Name", value: "createdAt" } },
          { kind: "Field", name: { kind: "Name", value: "repeat" } },
          { kind: "Field", name: { kind: "Name", value: "score" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "startedAt" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "completedAt" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "year" } },
                { kind: "Field", name: { kind: "Name", value: "month" } },
                { kind: "Field", name: { kind: "Name", value: "day" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "notes" } },
          { kind: "Field", name: { kind: "Name", value: "customLists" } },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaDetailFragment, unknown>;
export const MangaReviewFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaReview" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Review" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "summary" } },
          { kind: "Field", name: { kind: "Name", value: "score" } },
          { kind: "Field", name: { kind: "Name", value: "rating" } },
          { kind: "Field", name: { kind: "Name", value: "siteUrl" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "user" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "avatar" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "medium" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaReviewFragment, unknown>;
export const MangaCommunityFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaCommunity" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "favourites" } },
          {
            kind: "FragmentSpread",
            name: { kind: "Name", value: "MangaStats" },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "stats" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "statusDistribution" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "status" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "amount" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "reviews" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "3" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "sort" },
                value: { kind: "EnumValue", value: "RATING_DESC" },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "nodes" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "MangaReview" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaStats" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "weightedScore" } },
          { kind: "Field", name: { kind: "Name", value: "popularity" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "rankings" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "rank" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "allTime" } },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaReview" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Review" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "summary" } },
          { kind: "Field", name: { kind: "Name", value: "score" } },
          { kind: "Field", name: { kind: "Name", value: "rating" } },
          { kind: "Field", name: { kind: "Name", value: "siteUrl" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "user" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "avatar" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "medium" },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaCommunityFragment, unknown>;
export const MangaMediaFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaMedia" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "FragmentSpread",
            name: { kind: "Name", value: "MangaBase" },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "mediaListEntry" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "status" } },
                { kind: "Field", name: { kind: "Name", value: "progress" } },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaBase" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "title" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "userPreferred" },
                },
                { kind: "Field", name: { kind: "Name", value: "english" } },
                { kind: "Field", name: { kind: "Name", value: "romaji" } },
                { kind: "Field", name: { kind: "Name", value: "native" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "synonyms" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "coverImage" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "extraLarge" } },
                { kind: "Field", name: { kind: "Name", value: "large" } },
                { kind: "Field", name: { kind: "Name", value: "medium" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "genres" } },
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "chapters" } },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaMediaFragment, unknown>;
export const MangaRecommendationsFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaRecommendations" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "recommendations" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "sort" },
                value: { kind: "EnumValue", value: "RATING_DESC" },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "nodes" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      { kind: "Field", name: { kind: "Name", value: "id" } },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "rating" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "mediaRecommendation" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "isAdult" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "format" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "countryOfOrigin" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "trending" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "favourites" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "volumes" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startDate" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "year" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "month" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "day" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "FragmentSpread",
                              name: { kind: "Name", value: "MangaStats" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "mediaListEntry" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "id" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "status" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "FragmentSpread",
                              name: { kind: "Name", value: "MangaMedia" },
                              directives: [
                                {
                                  kind: "Directive",
                                  name: { kind: "Name", value: "nonreactive" },
                                },
                              ],
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaBase" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "title" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "userPreferred" },
                },
                { kind: "Field", name: { kind: "Name", value: "english" } },
                { kind: "Field", name: { kind: "Name", value: "romaji" } },
                { kind: "Field", name: { kind: "Name", value: "native" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "synonyms" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "coverImage" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "extraLarge" } },
                { kind: "Field", name: { kind: "Name", value: "large" } },
                { kind: "Field", name: { kind: "Name", value: "medium" } },
                { kind: "Field", name: { kind: "Name", value: "color" } },
              ],
            },
          },
          { kind: "Field", name: { kind: "Name", value: "genres" } },
          { kind: "Field", name: { kind: "Name", value: "status" } },
          { kind: "Field", name: { kind: "Name", value: "chapters" } },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaStats" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "weightedScore" } },
          { kind: "Field", name: { kind: "Name", value: "popularity" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "rankings" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "rank" } },
                { kind: "Field", name: { kind: "Name", value: "type" } },
                { kind: "Field", name: { kind: "Name", value: "allTime" } },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaMedia" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "FragmentSpread",
            name: { kind: "Name", value: "MangaBase" },
          },
          {
            kind: "Field",
            name: { kind: "Name", value: "mediaListEntry" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "status" } },
                { kind: "Field", name: { kind: "Name", value: "progress" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaRecommendationsFragment, unknown>;
export const MangaPrequelsFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "MangaPrequels" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Media" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "relations" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "edges" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "relationType" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "node" },
                        selectionSet: {
                          kind: "SelectionSet",
                          selections: [
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "id" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "type" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "format" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "chapters" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "status" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "coverImage" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "medium" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "title" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: {
                                      kind: "Name",
                                      value: "userPreferred",
                                    },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "romaji" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "english" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "native" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "synonyms" },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "startDate" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "year" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "month" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "day" },
                                  },
                                ],
                              },
                            },
                            {
                              kind: "Field",
                              name: { kind: "Name", value: "endDate" },
                              selectionSet: {
                                kind: "SelectionSet",
                                selections: [
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "year" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "month" },
                                  },
                                  {
                                    kind: "Field",
                                    name: { kind: "Name", value: "day" },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaPrequelsFragment, unknown>;
