---
type: GraphQL Mutation
title: DeleteThreadComment
description: Delete one of the viewer's own thread comments.
resource: ../../src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `DeleteThreadComment(id)`, answered with `deleted`.

- Asked first, from the comment's menu; offered only on the viewer's own comments.
- **A comment with replies stays as "Comment deleted"** until the thread is read again,
  since its replies stay in the thread; one without replies leaves the list. The
  thread's comment count goes down by one.
- Sent only online; a failure toasts. One request of the 30 a minute.
