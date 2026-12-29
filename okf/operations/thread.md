---
type: GraphQL Query
title: Thread
description: One forum thread with its opening post, for a link that opens it with no row cached.
resource: ../../apps/expo/src/features/manga/graphql/manga-threads.gql
tags: [manga, discussions, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

```graphql
query Thread($id: Int!) {
  Thread(id: $id) { ...ThreadRow body }
}
```

- **Asks for** the same fields as a row of [MangaThreads](manga-threads.md), opening
  post included.
- Sent only when a thread is opened from a link and no list holds it; opened from its
  row, it costs nothing.
- Sent only when a thread opens with no row of it cached (a link); from its row in Discussions the cached row answers.

## The native apps' query

Sent each time a thread opens from its row, since the row may be minutes old: it brings
the counts, the lock and the likes up to date, and a deleted thread closes its sheet with
"This thread no longer exists". Links don't open threads there yet.
