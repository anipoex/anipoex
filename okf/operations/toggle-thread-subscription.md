---
type: GraphQL Mutation
title: ToggleThreadSubscription
description: Subscribe the viewer to a thread, or unsubscribe.
resource: ../../apps/expo/src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `ToggleThreadSubscription(threadId, subscribe)`, answered with the
thread's `isSubscribed`.

- **Takes the state wanted**, so a retry is safe. The bell in the thread sheet's header
  shows the new state at once and goes back if AniList refuses (a toast says so).
- Sent only online, signed in. One request of the 30 a minute.
