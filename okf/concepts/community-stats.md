---
type: Domain Concept
title: Community stats
description: What AniList's readers say about a manga — weighted score, members and best all-time rank — where cover cards show them in place of the viewer's own progress, and the detail's cover popover.
resource: ../../apps/expo/src/features/manga/utils/community-stats.ts
tags: [manga, anilist, discovery]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

Three numbers from AniList, asked with one shared selection (`weightedScore`,
`popularity`, `rankings`) by every query that shows them, so their cached values agree:
[MangaSearch](../operations/manga-search.md), [MangaDetail](../operations/manga-detail.md)
for the manga itself and for the recommendations [Read next](../metrics/read-next.md) shows, and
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
The detail's own cover carries them too, from the detail's request.

- The score pill takes the cover's top-right corner, whole in its band's colour with a
  star; a 4-column grid drops its "%".
- The rank takes the top-left corner, neutral; past the top 100 the corner stays empty,
  and on a cover too narrow for both the rank gives way.
- Members take the progress caption's place, with a person glyph; none, no caption.
- Unread, downloads, the progress caption and bar are hidden. The spoken label says the
  rank's kind ("number 2 most popular"), the score and the members.

## On the manga detail

Under the synopsis, a Chapters | Discussions | Reviews switch picks what the detail lists,
Chapters first. The tab is part of the address (`?tab=discussions`, `?tab=reviews`), so a
link or a reload opens on it; switching replaces the address rather than adding a step
back. Chapters sends nothing, since it reads the detail's own request; Discussions lists
the manga's forum threads ([MangaThreads](../operations/manga-threads.md)); Reviews sends
a request only when the end of its list shows.

The cover opens a popover of the community figures, from the detail's own request:

- The figures, each shown only when AniList has it: the weighted score, members and the
  best all-time rank, each under the cover's own badge for it, then favourites, which the
  cover doesn't show. Each has its name and a line on what it counts. Two to a row, one at
  large text; a lone last figure takes the whole row.
- A bar of how readers file it: Reading, Completed, Planning, Paused, Dropped, each with
  its share, rounded so they add up to 100; under 1% reads "<1%". The spoken label names
  every share. The best rank is the cards' one: top 100 only.

With none of these the cover opens nothing.

Reviews lists the reviews, most helpful first: each shows its summary over its author,
their score out of 100 (when they gave one) and its helpful votes, and opens the full
review on AniList. The first 3 come with the detail; the rest load 10 at a time from
[MangaReviews](../operations/manga-reviews.md) as the end of the list comes into view.
"No reviews yet" without any.

## In the native apps

The search's cards show the same figures in the same places, with a rising line for most
popular; short of room, the rank loses its glyph before it gives way. The detail's cover
opens the same figures and shares, in a popover on Apple's systems and a sheet on the others.
Its switch has the same three lists, Chapters first, and the tab isn't part of an address.
