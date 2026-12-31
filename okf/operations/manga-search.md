---
type: GraphQL Query
title: MangaSearch
description: One page of AniList manga matching a search — text, genre, format, country, status, start year and ranges of years, chapters and volumes — in one of eight sorts, or the viewer's Read next suggestions narrowed and sorted the same way on the device.
resource: ../../apps/expo/src/features/manga/graphql/manga-search.gql
tags: [search, discovery]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

```graphql
query MangaSearch($page: Int!, $search: String, $genre: String, $format: MediaFormat,
  $country: CountryCode, $status: MediaStatus, $sort: [MediaSort], $startDateLike: String,
  $startDateGreater: FuzzyDateInt, $startDateLesser: FuzzyDateInt, $chaptersGreater: Int,
  $chaptersLesser: Int, $volumesGreater: Int, $volumesLesser: Int) {
  Page(page: $page, perPage: 30) {
    pageInfo { hasNextPage }
    media(type: MANGA, isAdult: false, format_not: NOVEL, search: $search, genre: $genre,
      format: $format, countryOfOrigin: $country, status: $status, sort: $sort,
      startDate_like: $startDateLike, startDate_greater: $startDateGreater,
      startDate_lesser: $startDateLesser, chapters_greater: $chaptersGreater,
      chapters_lesser: $chaptersLesser, volumes_greater: $volumesGreater,
      volumes_lesser: $volumesLesser) {
      id ...MangaStats ...MangaMedia
    }
  }
}
```

- **Sent when the search changes**: typing never sends a request; a submit, emptying the
  field, a pick or a filters sheet closed with a change does (on iOS only its OK applies; Cancel or a swipe
  drops the change). The parameters live in the `/search` URL
  (`q`, `genre`, `format`, `sort`, `status`, `country`, `year`, `years`, `chapters`,
  `volumes`, `recommended`), so a reload or a link brings the same search back; a value
  AniList wouldn't take is dropped before the request. Submitting or emptying the
  field drops the text and keeps the filters (a phone's keyboard can't submit an empty
  field); with no text and no filter, the search lists every manga
  by popularity.
- **Pages** of 30, `isAdult: false`; the next page loads while `hasNextPage`.
- **Novels are never listed** (`format_not: NOVEL`): the app reads chapters, not prose.
- **Format**: all, `manga` → `MANGA` or `one-shot` → `ONE_SHOT`. AniList has no manhwa
  or manhua format: they are manga from Korea or China, picked under **Country**
  (`JP`, `KR`, `CN`, `TW`). An older link's `format=manhwa` or `manhua` reads as that
  country.
- **Status**: `releasing`, `finished`, `not-yet-released`, `hiatus`, `cancelled` →
  `RELEASING`, `FINISHED`, `NOT_YET_RELEASED`, `HIATUS`, `CANCELLED`.
- **Year** → `startDate_like: "YYYY%"`, a [fuzzy date](../concepts/fuzzy-date.md) int
  read as text: manga that started in that year.
- **Ranges**, written `min-max` in the URL, either side open (`years=2012-2020`,
  `chapters=85-`, `volumes=-40`). AniList's bounds leave the value out, so each one sits
  one past what the user picked: chapters 85 to 196 → `chapters_greater: 84`,
  `chapters_lesser: 197`, the same for volumes; years 2012 to 2020 →
  `startDate_greater: 20119999`, `startDate_lesser: 20210000`. The controls run from
  1940 to next year, 0 to 500 chapters and 0 to 50 volumes; a side at its end is open,
  and a manga without the value (an unknown chapter count) is left out by any range on
  it.
- **Sort**: `relevance` → `SEARCH_MATCH`, `title` → `TITLE_ROMAJI` (A to Z),
  `popularity` → `POPULARITY_DESC`, `score` → `SCORE_DESC`, `trending` →
  `TRENDING_DESC`, `favorites` → `FAVOURITES_DESC`, `added` → `ID_DESC` (newest on
  AniList), `released` → `START_DATE_DESC`. With no sort picked: `SEARCH_MATCH` when
  there is text, else `POPULARITY_DESC`. *Relevance* is offered only with text or in
  *For you*; a link that asks for it elsewhere sorts by popularity.
- **Filters** (status, country, year and the three ranges) count on the Filters chip
  and show as chips that each remove one. *Clear all* removes those and keeps the text,
  format, genre and sort. On phones they are set in a sheet and applied once it closes;
  on the web in a panel under the chips, each as it lands, a slider once let go.
- A Home section with search parameters opens this same search with them.
- **For you** (`recommended=true`; the first chip, or the first item of the iOS
  filter menu) shows the viewer's
  [Read next](../metrics/read-next.md) suggestions instead, in their order, under the
  title *For you*, and the field reads "Search recommendations". This query is never sent then: text, filters and sorts
  all work on the suggestions already loaded, on the device, meaning what they mean
  above. Submitted text keeps those whose romaji, English, native title or a synonym
  holds it, ignoring case and accents. *Relevance*, the default here, keeps the
  suggestions' order; *score* sorts by the weighted score the cards show (AniList's own
  score sort reads the average score); the rest sort as AniList would, a missing value
  last and a tie keeping the suggestions' order. When nothing matches, "Search AniList"
  turns the mode off with the same text and filters. A manga added to Planning leaves the
  grid at once.
- Results come in the card shape of [manga](../concepts/manga.md), with their
  [community stats](../concepts/community-stats.md), which the grid shows.

## In the native apps

The same query, asking also for the viewer's `mediaListEntry`, with the same filters and
sorts. It opens from Home: from its field, or with *Browse popular manga*, which asks for
everything. What differs:

- The search isn't part of an address. It stays open while the other pages are visited, and
  closes with the way back to Home or when the account changes.
- A filters sheet applies on every system however it closes, with one request.
- The next page is asked as the end of the grid shows. After five in a minute it waits for
  *Load more*, as AniList takes few requests a minute from the whole app; one that fails
  waits for *Try again*.
- A card's menu has *Add to Planning* only when both AniList's answer and the lists, once
  loaded, say the manga is in none: adding one that is would lose its status. One that AniList
  has in a list and the device doesn't was added elsewhere, so the lists are asked again.
- *For you* and the sections that open a search come with the rest of Home.
