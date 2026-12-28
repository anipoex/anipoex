---
type: GraphQL Mutation
title: DeleteThread
description: Delete one of the viewer's own threads.
resource: ../../apps/expo/src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `DeleteThread(id)`, answered with `deleted`.

- Asked first, from the opening post's menu in the thread's sheet; offered only on a
  thread the viewer wrote.
- **Once deleted**, the sheet closes with "Thread deleted" and the thread leaves the
  [Apollo cache](../stores/apollo-cache.md), so its row leaves Discussions. What AniList
  does with its comments is unconfirmed.
- Sent only online; a failure or `deleted: false` toasts and keeps the sheet open. One
  request of the 30 a minute.
