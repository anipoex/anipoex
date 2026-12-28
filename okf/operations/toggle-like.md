---
type: GraphQL Mutation
title: ToggleLike
description: Flip the viewer's like on a thread's opening post or one of its comments.
resource: ../../apps/expo/src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `ToggleLikeV2(id, type)` with `type` `THREAD` (the opening post) or
`THREAD_COMMENT`, answered with the new like count and whether the viewer likes it.

- **Only flips**: there is no "like" or "unlike", so a retry would undo it. Each tap shows
  at once and the send waits until taps pause for 0.8 s; an even number of taps sends
  nothing.
- A failure puts back what AniList last said and toasts. Sent only online, signed in.
- Zero or one request of the 30 a minute per burst of taps.
