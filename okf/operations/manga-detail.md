---
type: GraphQL Query
title: MangaDetail
description: One manga by AniList id, with the detail fields, the viewer's full list entry, AniList's top 10 recommendations, which Read next reads, and its relations, for a sequel's prequels.
resource: ../../src/features/manga/graphql/manga-detail.gql
tags: [manga, detail, recommendations]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

```graphql
query MangaDetail($id: Int!) {
  Media(id: $id, type: MANGA) { id ...MangaDetail ...MangaRecommendations ...MangaPrequels }
}
```

- **Returns** the detail shape of [manga](../concepts/manga.md): list fields plus
  description, banner, `averageScore`, start year, 6 staff by relevance, and the
  [list entry](../concepts/list-entry.md) (status, progress, score, dates including when it was last updated and created, notes, repeat count).
- **Recommendations**: AniList's top 10 for it by votes, each with its
  [community stats](../concepts/community-stats.md), format, country, status, start
  date, chapters, volumes, trending, favourites and whether it is on the viewer's list.
  The screen doesn't show them: they are what [Read next](../metrics/read-next.md)
  suggests from, which is why opening a manga makes it a pick.
- **Relations**: each with its type, format, chapters and titles; the nearest prequel in
  print starts the manga's [season offsets](../stores/season-offsets.md), and further ones
  come from [Prequels](prequels.md). With them the query scores 106 of AniList's 500 (measured).
- **Cache first**: the screen paints from the cache at once, with what
  [MangaList](manga-list.md) already fetched, and the query fills in what is missing. A
  detail cached before recommendations or relations were asked for is fetched once more.
- Pull to refresh always hits the network.
- Error toast: "Couldn't load this manga".
