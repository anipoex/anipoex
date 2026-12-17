---
type: REST Request
title: MangaUpdates series search
description: Finds MangaUpdates series by title, for manga AniList doesn't have.
resource: ../../src/features/trackers/mangaupdates/mangaupdates.ts
tags: [mangaupdates, search, tracker]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-17T00:00:00Z }
---

`POST https://api.mangaupdates.com/v1/series/search` with
`{ search, stype: "title", page, perpage: 25 }`. Public: no account, no token.
[MangaUpdates' API docs](https://api.mangaupdates.com/).

- **Matches** the title and the series' other titles. Each hit's record carries the id,
  title, cover, type, year, genres and description; there is a next page while
  `page × 25` is under `total_hits`.
- **Ids** are integers past 2^32, kept as strings (`55808135203`).
- **Search screen**: a switch picks AniList or MangaUpdates (none in a browser, which
  can't reach it), and AniList's empty result offers MangaUpdates with the same text.
  Filters are AniList's only. A series a later page repeats shows once; a hit has no
  finished flag, so its status is unknown.
- Shared rules for MangaUpdates are on [MangaUpdates series](mangaupdates-series.md).
