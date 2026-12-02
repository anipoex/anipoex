---
type: Domain Concept
title: Community stats
description: What AniList's readers say about a manga — weighted score, members and best all-time rank — and where cover cards show them in place of the viewer's own progress.
resource: ../../src/features/manga/utils/community-stats.ts
tags: [manga, anilist, discovery]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

Three numbers from AniList, asked with one shared selection (`weightedScore`,
`popularity`, `rankings`) by every query that shows them, so their cached values agree:
[MangaSearch](../operations/manga-search.md), the recommendations of
[MangaDetail](../operations/manga-detail.md) that [Read next](../metrics/read-next.md) shows, and
the discovery sections of [HomeSections](../operations/home-sections.md).

- **Score**: AniList's weighted score, 0–100 (`averageScore` is deprecated). Bands at
  AniList's own cut-offs: 75 and up green, 60–74 yellow, below 60 red. None yet: a grey
  "–".
- **Members**: `popularity`, the number of lists that hold it, short ("338k", "1.2M").
- **Rank**: the best all-time ranking, rated before popular on a tie, shown only in the
  top 100 ("#12"), with its kind's glyph: a trophy for top rated, a heart for most
  popular.

## On cover cards

Catalog grids show these in community mode: the search (For you included)
and Home's Popular releasing, New this year, Top rated and Manhwa. Your manga list,
Continue reading and From your Planning keep the viewer's own badges; a grid shows
community stats only when its screen asks, so stats a search cached never reach the list.

- The score pill takes the cover's top-right corner, whole in its band's colour with a
  star; a 4-column grid drops its "%".
- The rank takes the top-left corner, neutral; past the top 100 the corner stays empty,
  and on a cover too narrow for both the rank gives way.
- Members take the progress caption's place, with a person glyph; none, no caption.
- Unread, downloads, the progress caption and bar are hidden. The spoken label says the
  rank's kind ("number 2 most popular"), the score and the members.
