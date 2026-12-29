---
type: GraphQL Query
title: ForumReplies
description: One thread's top-level comments, 25 a page, oldest first, each with its whole reply tree.
resource: ../../apps/expo/src/features/manga/graphql/thread-comments.gql
tags: [manga, discussions, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

```graphql
query ForumReplies($threadId: Int!, $page: Int!) {
  Page(page: $page, perPage: 25) {
    pageInfo { currentPage hasNextPage lastPage }
    threadComments(threadId: $threadId, sort: [ID]) { id comment createdAt likeCount isLiked isLocked siteUrl user { id name avatar { medium } } childComments }
  }
}
```

- **Asks for** each comment's text (AniList's markdown), author and avatar, when it was
  posted, its likes and whether the viewer liked it, whether it is locked, its link, and
  its replies.
- **Replies come signed in or out**: each top-level comment brings its whole tree as
  `childComments`, untyped and unpaged, any depth.
- **Named and written this way on purpose**: AniList sends `childComments: null` when the
  operation's name starts with `ThreadComment` or the comment's fields come through a
  fragment (checked 2026-12-14, signed in and out).
- **Always oldest first**: AniList ignores `ID_DESC` here (and on the root
  `ThreadComment` query, which returns only one comment), so the newest comments are on
  the last page. `lastPage` lets the sheet open there.
- **Kept apart per thread**: each keeps its own pages and `pageInfo`, though AniList's
  `Page` has no id.
- Paging counts top-level comments only: a long reply tree comes whole with its comment.
- Sent when a thread's sheet opens, once per page as its list reaches the end (past 5 pages in a minute, only on a Load more tap), once for "Jump to latest" (the last page), and every minute for the last loaded page while the sheet is in use (in front, online, used in the last 5 minutes).
- **A 429 pauses it**: the next page waits for a Load more tap and the minute's poll
  skips two minutes; replies still send.
- Scores at most 250 of AniList's 500 (sent aliased twice and accepted, 2026-12-14,
  before `lastPage` was added); one request of the 30 a minute.

## The native apps' query

The same query, in [`Threads.graphql`](../../packages/shared/src/commonMain/graphql/Threads.graphql), with the same pages, limits and
minute's poll. Nothing is stored: closing the sheet forgets the comments, and the draft
with them, so closing with one asks first. New comments the poll brings show as
"2 new comments" over the list.
