---
type: GraphQL Query
title: MangaThreads
description: One manga's forum threads, 20 a page, in one of AniList's thread orders, each with its opening post.
resource: ../../apps/expo/src/features/manga/graphql/manga-threads.gql
tags: [manga, detail, discussions, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

```graphql
query MangaThreads($mediaId: Int!, $page: Int!, $sort: [ThreadSort]) {
  Page(page: $page, perPage: 20) {
    pageInfo { currentPage hasNextPage }
    threads(mediaCategoryId: $mediaId, sort: $sort) { ...ThreadRow body }
  }
}
```

- **Asks for** each thread's title, author and avatar, whether it is pinned, locked,
  liked or followed by the viewer, its reply and like counts, when it was started and
  last answered, who answered last, its link and its opening post (`body`), so
  opening a thread from its row sends nothing for the post.
- **Orders**: Latest is `[IS_STICKY, REPLIED_AT_DESC]`, New `[IS_STICKY, ID_DESC]`,
  Popular `[REPLY_COUNT_DESC]`.
- **Kept apart per manga and order**: each keeps its own pages and `pageInfo`, though
  AniList's `Page` has no id.
- Sent when the detail's Discussions tab first shows, then once per page as the list reaches its end (past 5 pages in a minute, only on a Load more tap), and once per sort (Latest, New, Popular; chosen per device). A sort already loaded is read from the cache.
- Scores at most 250 of AniList's 500 (sent aliased twice and accepted, 2026-12-14);
  one request of the 30 a minute.

## The native apps' query

[`Threads.graphql`](../../packages/shared/src/commonMain/graphql/Threads.graphql) asks for the same rows in the same three orders.
Lists stay in memory only, for the last manga shown: another manga, another account or 10
minutes since they were read ask again. The order chosen is kept on the device.
