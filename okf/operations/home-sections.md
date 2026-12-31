---
type: GraphQL Query
title: HomeSections
description: Each Home section, one request per section — rails of manga, the viewer's Planning list, list activity and the genre list.
resource: ../../apps/expo/src/features/home/graphql/home-sections.gql
tags: [home, discovery]
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-05T00:00:00Z }
---

```graphql
query HomeSections($userId: Int!, $year: FuzzyDateInt!, $trending: Boolean!, …, $global: Boolean!) {
  trending: Page(perPage: 10) @include(if: $trending) { media(type: MANGA, isAdult: false, sort: TRENDING_DESC) { id ...MangaMedia } }
  …
  genres: GenreCollection @include(if: $genres)
}
```

- **One request per section.** Each section is an aliased field behind an
  `@include` flag. Home reads every section visible in the
  [Home layout](../stores/home-layout.md) from the cache, and asks AniList for each
  missing or stale one alone, with only its flag on ([Home fetched](../stores/home-fetched.md)). *Continue
  reading* has no flag: it comes from what the device read, not from this query; nor
  has *Read next* (`because`), worked out from cached details ([Read next](../metrics/read-next.md)),
  nor *Your reading* (`reading`), which asks [ReadingActivity](reading-activity.md) instead,
  nor *New seasons* (`seasons`), read from the cached list and details
  ([next seasons](../stores/next-seasons.md)): it costs no request.
- **Variables**: the [viewer](../concepts/viewer.md)'s `id`, `year` as the
  [fuzzy date](../concepts/fuzzy-date.md) int of January 1st of the current year
  (`20260000`), and one flag per section. Skipped until the viewer is known.
- **Cost**: AniList limits requests per minute (90, lowered to 30 when it is under
  load) and charges each root field that runs as one request, batched or not. Home
  spends one per stale section: Balanced 5 on a cold cache, nothing when every
  section is fresh, and one for a section just turned on; hidden sections cost
  nothing. At most three go out at once, and a 429 stops the rest until AniList's
  wait ends.

| Section | AniList field and arguments |
|---|---|
| `trending` | `Page(perPage: 10) { media(type: MANGA, isAdult: false, sort: TRENDING_DESC) }` |
| `releasing` | Same, `status: RELEASING, sort: POPULARITY_DESC` |
| `new` | Same, `startDate_greater: $year, sort: POPULARITY_DESC` |
| `top` | Same, `sort: SCORE_DESC` |
| `manhwa` | Same, `countryOfOrigin: "KR", sort: POPULARITY_DESC` |
| `planning` | `Page(perPage: 10) { mediaList(userId, type: MANGA, status: PLANNING, sort: UPDATED_TIME_DESC) }` |
| `following` | `Page(perPage: 8) { activities(isFollowing: true, type: MANGA_LIST, sort: ID_DESC) }`: list updates (status, progress, when, who, which manga) |
| `global` | Same as `following`, from everyone |
| `genres` | `GenreCollection` |

- Every manga comes in the card shape of [manga](../concepts/manga.md), so a tap opens
  its detail from the cache. `releasing`, `new`, `top` and `manhwa` also ask for their
  [community stats](../concepts/community-stats.md), which their cards show.
- Error toast: "Couldn't load Home".

## In the native apps

The same sections, but no query of their own: a rail asks the first page of
[MangaSearch](manga-search.md) with the parameters its *See all* opens, and keeps the first
10. So a rail and the search it opens share one cached answer, and novels never show.

| Section | Asked with |
|---|---|
| `trending`, `releasing`, `new`, `top`, `manhwa` | [MangaSearch](manga-search.md): by trending; releasing, by popularity; this year, by popularity; by score; from Korea, by popularity |
| `because`, only with nothing to suggest | [MangaSearch](manga-search.md): format manga, this year, by score |
| `following`, `global` | `HomeActivity`: the 8 newest list updates, without the viewer's own |
| `genres` | `Genres`: `GenreCollection` |
| `reading` | [ReadingActivity](reading-activity.md) |
| `planning` | Nothing: the library already has it |

- Each goes alone, three at a time, and keeps for as long as in the earlier apps
  ([Home fetched](../stores/home-fetched.md)).
- A section that failed with nothing cached is left out. Only when none has an answer does
  Home say so, with *Try again*.
