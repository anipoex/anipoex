---
type: GraphQL Query
title: ReadingGenres
description: The viewer's five genres with the most chapters read, all time, for the Stats screen.
resource: ../../apps/expo/src/features/stats/graphql/reading-stats.gql
tags: [stats]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

```graphql
query ReadingGenres($userId: Int!) {
  User(id: $userId) {
    id
    statistics { manga { chaptersRead genres(sort: [PROGRESS_DESC], limit: 5) { genre chaptersRead } } }
  }
}
```

- **Asks for** AniList's own all-time manga statistics: per genre, the chapters read in
  the viewer's entries of that genre, and all chapters read. A manga counts in each of
  its genres, so the shares of the total add up past 100%.
- **Sorted** by chapters read, most first (AniList's `PROGRESS_DESC`, sorted again on
  the device).
- **Sent** only when the Stats screen shows, at most every 12 hours (all-time figures
  barely move, as with Home's catalog rails): one request.
- **Never cached** and **silent**: kept in [reading stats](../stores/reading-stats.md).

The native apps ask it the same way, only when their Stats screen shows.
