---
type: GraphQL Query
title: ThreadComments
description: One thread's top-level comments, 25 a page, oldest first, each with its whole reply tree when signed in.
resource: ../../src/features/manga/graphql/thread-comments.gql
tags: [manga, discussions, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

```graphql
query ThreadComments($threadId: Int!, $page: Int!) {
  Page(page: $page, perPage: 25) {
    pageInfo { currentPage hasNextPage lastPage }
    threadComments(threadId: $threadId, sort: [ID]) { ...ThreadComment childComments }
  }
}
```

- **Asks for** each comment's text (AniList's markdown), author and avatar, when it was
  posted, its likes and whether the viewer liked it, whether it is locked, its link, and
  its replies.
- **Replies come only on a signed-in request**: each top-level comment brings its whole
  tree as `childComments`, untyped and unpaged, any depth. Signed out, AniList sends
  `childComments: null`, so only top-level comments show.
- **Always oldest first**: AniList ignores `ID_DESC` here (and on the root
  `ThreadComment` query, which returns only one comment), so the newest comments are on
  the last page. `lastPage` lets the sheet open there.
- **Kept apart per thread**: each keeps its own pages and `pageInfo`, though AniList's
  `Page` has no id.
- Paging counts top-level comments only: a long reply tree comes whole with its comment.
- Not sent yet: the thread sheet will send it.
- Scores at most 250 of AniList's 500 (sent aliased twice and accepted, 2026-12-14,
  before `lastPage` was added); one request of the 30 a minute.
