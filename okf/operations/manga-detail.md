---
type: GraphQL Query
title: MangaDetail
description: One manga by AniList id, with the detail fields, the viewer's full list entry, the community figures its cover opens (reader stats), the first 3 rows of its Reviews tab, AniList's top 10 recommendations, which Read next reads, and its relations, for a sequel's prequels.
resource: ../../apps/expo/src/features/manga/graphql/manga-detail.gql
tags: [manga, detail, recommendations, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

```graphql
query MangaDetail($id: Int!) {
  Media(id: $id, type: MANGA) {
    id ...MangaDetail ...MangaRecommendations ...MangaPrequels ...MangaCommunity
  }
}
```

- **Returns** the detail shape of [manga](../concepts/manga.md): list fields plus
  description, format, country of origin (which the screen shows beside the cover as two
  lines, "Manhwa" and "South Korea"), banner, its [community stats](../concepts/community-stats.md), start date, 6 staff by relevance, and the
  [list entry](../concepts/list-entry.md) (status, progress, score, dates including when it was last updated and created, notes, repeat count).
- **Recommendations**: AniList's top 10 for it by votes, each with its
  [community stats](../concepts/community-stats.md), format, country, status, start
  date, chapters, volumes, trending, favourites and whether it is on the viewer's list.
  The screen doesn't show them: they are what [Read next](../metrics/read-next.md)
  suggests from, which is why opening a manga makes it a pick.
- **Community**: favourites, how many readers file it under each status, and the 3 most
  helpful reviews (votes first) with their summary, author, author's avatar, author's score, votes and
  link, which open the Reviews tab; [MangaReviews](manga-reviews.md) brings the rest. No
  forum threads: a second root field would make the query two AniList requests.
- **Relations**: each with its type, format, chapters, publication status, smallest cover,
  titles and start and end dates; the nearest prequel in print that started before the
  manga starts its [season offsets](../stores/season-offsets.md), and further ones come from
  [Prequels](prequels.md). A finished manga's sequel, with its status and cover, is what
  its [next seasons](../stores/next-seasons.md) card, notice and Home row show, at no request
  of their own. The manga's own start and end are whole dates, since their days date a
  season's pace. The query scores 196 of AniList's 500 (measured 2026-12-07, Apollo's
  `__typename` included; 192 before the relations' status and cover), and 2 more since
  the format and country (one point a scalar, not measured again).
- **Cache first**: the screen paints from the cache at once, with what
  [MangaList](manga-list.md) already fetched, and the query fills in what is missing. A
  detail cached before recommendations, relations or the relations' status and cover were
  asked for is fetched once more as it opens. A relation's cover merges with the sizes
  other queries cached for the same manga, so neither replaces the other.
- Pull to refresh always hits the network.
- Error toast: "Couldn't load this manga".

## The native apps' query

[`MangaDetail.graphql`](../../packages/shared/src/commonMain/graphql/MangaDetail.graphql)
asks only for what the native page shows: the library's fields plus description, format,
country of origin, banner, start and end years, 6 staff by relevance, the
[community stats](../concepts/community-stats.md), the 3 most helpful reviews, the 10
recommendations [Read next](../metrics/read-next.md) suggests from, and the relations a
[season offset](../stores/season-offsets.md) and the [next season](../stores/next-seasons.md) need,
with their covers.
The list entry isn't in it: the page reads it from the library, with its
[pending change](../stores/pending-progress.md) over it.

- The page paints from the library or its own last answer, then asks again each time it
  opens. A failure is only said when the page was never loaded before, with Retry.
