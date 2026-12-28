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
/** Thread sort enums */
export type ThreadSort =
  | "CREATED_AT"
  | "CREATED_AT_DESC"
  | "ID"
  | "ID_DESC"
  | "IS_STICKY"
  | "REPLIED_AT"
  | "REPLIED_AT_DESC"
  | "REPLY_COUNT"
  | "REPLY_COUNT_DESC"
  | "SEARCH_MATCH"
  | "TITLE"
  | "TITLE_DESC"
  | "UPDATED_AT"
  | "UPDATED_AT_DESC"
  | "VIEW_COUNT"
  | "VIEW_COUNT_DESC";

export type MangaThreadsQueryVariables = Exact<{
  mediaId: number;
  page: number;
  sort?:
    | Array<Types.ThreadSort | null | undefined>
    | Types.ThreadSort
    | null
    | undefined;
}>;

export type MangaThreadsQuery = {
  Page: {
    __typename: "Page";
    pageInfo: {
      __typename: "PageInfo";
      currentPage: number | null;
      hasNextPage: boolean | null;
    } | null;
    threads: Array<{
      __typename: "Thread";
      body: string | null;
      id: number;
      title: string | null;
      isSticky: boolean | null;
      isLocked: boolean | null;
      isSubscribed: boolean | null;
      isLiked: boolean | null;
      replyCount: number | null;
      likeCount: number;
      repliedAt: number | null;
      createdAt: number;
      siteUrl: string | null;
      user: {
        __typename: "User";
        id: number;
        name: string;
        avatar: { __typename: "UserAvatar"; medium: string | null } | null;
      } | null;
      replyUser: { __typename: "User"; id: number; name: string } | null;
    } | null> | null;
  } | null;
};

export type ThreadQueryVariables = Exact<{
  id: number;
}>;

export type ThreadQuery = {
  Thread: {
    __typename: "Thread";
    body: string | null;
    id: number;
    title: string | null;
    isSticky: boolean | null;
    isLocked: boolean | null;
    isSubscribed: boolean | null;
    isLiked: boolean | null;
    replyCount: number | null;
    likeCount: number;
    repliedAt: number | null;
    createdAt: number;
    siteUrl: string | null;
    user: {
      __typename: "User";
      id: number;
      name: string;
      avatar: { __typename: "UserAvatar"; medium: string | null } | null;
    } | null;
    replyUser: { __typename: "User"; id: number; name: string } | null;
  } | null;
};

export const MangaThreadsDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "MangaThreads" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: {
            kind: "Variable",
            name: { kind: "Name", value: "mediaId" },
          },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "page" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
          },
        },
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "sort" } },
          type: {
            kind: "ListType",
            type: {
              kind: "NamedType",
              name: { kind: "Name", value: "ThreadSort" },
            },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "Page" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "page" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "page" },
                },
              },
              {
                kind: "Argument",
                name: { kind: "Name", value: "perPage" },
                value: { kind: "IntValue", value: "20" },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "Field",
                  name: { kind: "Name", value: "pageInfo" },
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "currentPage" },
                      },
                      {
                        kind: "Field",
                        name: { kind: "Name", value: "hasNextPage" },
                      },
                    ],
                  },
                },
                {
                  kind: "Field",
                  name: { kind: "Name", value: "threads" },
                  arguments: [
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "mediaCategoryId" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "mediaId" },
                      },
                    },
                    {
                      kind: "Argument",
                      name: { kind: "Name", value: "sort" },
                      value: {
                        kind: "Variable",
                        name: { kind: "Name", value: "sort" },
                      },
                    },
                  ],
                  selectionSet: {
                    kind: "SelectionSet",
                    selections: [
                      {
                        kind: "FragmentSpread",
                        name: { kind: "Name", value: "ThreadRow" },
                      },
                      { kind: "Field", name: { kind: "Name", value: "body" } },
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
      name: { kind: "Name", value: "ThreadRow" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Thread" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "title" } },
          { kind: "Field", name: { kind: "Name", value: "isSticky" } },
          { kind: "Field", name: { kind: "Name", value: "isLocked" } },
          { kind: "Field", name: { kind: "Name", value: "isSubscribed" } },
          { kind: "Field", name: { kind: "Name", value: "isLiked" } },
          { kind: "Field", name: { kind: "Name", value: "replyCount" } },
          { kind: "Field", name: { kind: "Name", value: "likeCount" } },
          { kind: "Field", name: { kind: "Name", value: "repliedAt" } },
          { kind: "Field", name: { kind: "Name", value: "createdAt" } },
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
          {
            kind: "Field",
            name: { kind: "Name", value: "replyUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<MangaThreadsQuery, MangaThreadsQueryVariables>;
export const ThreadDocument = {
  kind: "Document",
  definitions: [
    {
      kind: "OperationDefinition",
      operation: "query",
      name: { kind: "Name", value: "Thread" },
      variableDefinitions: [
        {
          kind: "VariableDefinition",
          variable: { kind: "Variable", name: { kind: "Name", value: "id" } },
          type: {
            kind: "NonNullType",
            type: { kind: "NamedType", name: { kind: "Name", value: "Int" } },
          },
        },
      ],
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          {
            kind: "Field",
            name: { kind: "Name", value: "Thread" },
            arguments: [
              {
                kind: "Argument",
                name: { kind: "Name", value: "id" },
                value: {
                  kind: "Variable",
                  name: { kind: "Name", value: "id" },
                },
              },
            ],
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                {
                  kind: "FragmentSpread",
                  name: { kind: "Name", value: "ThreadRow" },
                },
                { kind: "Field", name: { kind: "Name", value: "body" } },
              ],
            },
          },
        ],
      },
    },
    {
      kind: "FragmentDefinition",
      name: { kind: "Name", value: "ThreadRow" },
      typeCondition: {
        kind: "NamedType",
        name: { kind: "Name", value: "Thread" },
      },
      selectionSet: {
        kind: "SelectionSet",
        selections: [
          { kind: "Field", name: { kind: "Name", value: "id" } },
          { kind: "Field", name: { kind: "Name", value: "title" } },
          { kind: "Field", name: { kind: "Name", value: "isSticky" } },
          { kind: "Field", name: { kind: "Name", value: "isLocked" } },
          { kind: "Field", name: { kind: "Name", value: "isSubscribed" } },
          { kind: "Field", name: { kind: "Name", value: "isLiked" } },
          { kind: "Field", name: { kind: "Name", value: "replyCount" } },
          { kind: "Field", name: { kind: "Name", value: "likeCount" } },
          { kind: "Field", name: { kind: "Name", value: "repliedAt" } },
          { kind: "Field", name: { kind: "Name", value: "createdAt" } },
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
          {
            kind: "Field",
            name: { kind: "Name", value: "replyUser" },
            selectionSet: {
              kind: "SelectionSet",
              selections: [
                { kind: "Field", name: { kind: "Name", value: "id" } },
                { kind: "Field", name: { kind: "Name", value: "name" } },
              ],
            },
          },
        ],
      },
    },
  ],
} as unknown as DocumentNode<ThreadQuery, ThreadQueryVariables>;
