---
type: GraphQL Mutation
title: DeleteMangaTracking
description: Remove the viewer's list entry for a manga by entry id.
resource: ../../apps/expo/src/features/manga/graphql/manga-tracking.gql
tags: [tracking, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

```graphql
mutation DeleteMangaTracking($id: Int!) { DeleteMediaListEntry(id: $id) { deleted } }
```

- Takes the **entry** id, not the media id.
- When `deleted` is true: `Media.mediaListEntry` becomes null, the `MediaList` is
  evicted from the cache and garbage-collected.
- Nothing is refetched: the entry is taken out of the cached
  [MangaList](manga-list.md) and [MangaListCounts](manga-list-counts.md) results.
- Sent from [Pending entries](../stores/pending-progress.md): the entry leaves its lists and
  the sheet closes at once. A refusal toasts "Couldn't remove this from your list" and puts
  the entry back.
