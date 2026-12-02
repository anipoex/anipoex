/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> =
  | T
  | {
      [P in keyof T]?: P extends " $fragmentName" | "__typename" ? T[P] : never;
    };

import type { TypedDocumentNode as DocumentNode } from "@graphql-typed-document-node/core";
import type * as Types from "@/graphql/types.generated";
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

export type ReadNextRecommendationFragment = {
  __typename: "Recommendation";
  id: number;
  rating: number | null;
  mediaRecommendation: {
    __typename: "Media";
    id: number;
    isAdult: boolean | null;
    weightedScore: number | null;
    popularity: number | null;
    synonyms: Array<string | null> | null;
    genres: Array<string | null> | null;
    status: Types.MediaStatus | null;
    chapters: number | null;
    rankings: Array<{
      __typename: "MediaRank";
      id: number;
      rank: number;
      type: Types.MediaRankType;
      allTime: boolean | null;
      context: string;
    } | null> | null;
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
  } | null;
};

export type ReadNextQueryVariables = Exact<{
  m0?: number | null | undefined;
  has0: boolean;
  m1?: number | null | undefined;
  has1: boolean;
  m2?: number | null | undefined;
  has2: boolean;
  m3?: number | null | undefined;
  has3: boolean;
  m4?: number | null | undefined;
  has4: boolean;
  m5?: number | null | undefined;
  has5: boolean;
  m6?: number | null | undefined;
  has6: boolean;
  m7?: number | null | undefined;
  has7: boolean;
  m8?: number | null | undefined;
  has8: boolean;
  m9?: number | null | undefined;
  has9: boolean;
}>;

export type ReadNextQuery = {
  p0?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p1?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p2?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p3?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p4?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p5?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p6?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p7?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p8?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
  p9?: {
    __typename: "Page";
    recommendations: Array<{
      __typename: "Recommendation";
      id: number;
      rating: number | null;
      mediaRecommendation: {
        __typename: "Media";
        id: number;
        isAdult: boolean | null;
        weightedScore: number | null;
        popularity: number | null;
        synonyms: Array<string | null> | null;
        genres: Array<string | null> | null;
        status: Types.MediaStatus | null;
        chapters: number | null;
        rankings: Array<{
          __typename: "MediaRank";
          id: number;
          rank: number;
          type: Types.MediaRankType;
          allTime: boolean | null;
          context: string;
        } | null> | null;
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
      } | null;
    } | null> | null;
  } | null;
};

export const ReadNextRecommendationFragmentDoc = {
  kind: "Document",
  definitions: [
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "ReadNextRecommendation" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Recommendation" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "rating" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "mediaRecommendation" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "isAdult" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "weightedScore" },
                },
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
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "allTime" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "context" },
                      },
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
} as unknown as DocumentNode<ReadNextRecommendationFragment, unknown>;
export const ReadNextDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "ReadNext" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m0" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has0" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m1" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has1" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m2" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has2" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m3" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has3" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m4" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has4" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m5" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has5" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m6" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has6" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m7" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has7" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m8" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has8" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "m9" } },
          type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "has9" } },
          type: {
            kind: "NonNullType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "Boolean" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            alias: { kind: "Name", value: "p0" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has0" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m0" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p1" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has1" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m1" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p2" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has2" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m2" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p3" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has3" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m3" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p4" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has4" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m4" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p5" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has5" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m5" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p6" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has6" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m6" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p7" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has7" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m7" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p8" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has8" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m8" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            kind: "Field",
            alias: { kind: "Name", value: "p9" },
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "10" },
              },
            ],
            directives: [
              {
                kind: "Directive",
                name: { kind: "Name", value: "include" },
                arguments: [
                  {
                    kind: "Argument",
                    name: { kind: "Name", value: "if" },
                    value: {
                      kind: "Variable",
                      name: { kind: "Name", value: "has9" },
                    },
                  },
                ],
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "recommendations" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "m9" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "onList" },
                      value: { kind: "BooleanValue", value: true },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "rating_greater" },
                      value: { kind: "IntValue", value: "0" },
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
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ReadNextRecommendation" },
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
      name: { kind: "Name", value: "ReadNextRecommendation" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Recommendation" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "rating" } },
          {
            kind: "Field",
            name: { kind: "Name", value: "mediaRecommendation" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "isAdult" } },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "weightedScore" },
                },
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
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "allTime" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "context" },
                      },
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
} as unknown as DocumentNode<ReadNextQuery, ReadNextQueryVariables>;
