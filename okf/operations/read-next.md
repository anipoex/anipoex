---
type: GraphQL Query
title: ReadNext
description: AniList's recommendations for the manga the viewer read last, filtered and sorted by AniList, one block per manga in one request.
resource: ../../src/features/home/graphql/read-next.gql
tags: [home, discovery, recommendations]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-01T00:00:00Z }
---

```graphql
query ReadNext($m0: Int, $has0: Boolean!, …, $m9: Int, $has9: Boolean!) {
  p0: Page(perPage: 10) @include(if: $has0) {
    recommendations(mediaId: $m0, onList: true, rating_greater: 0, sort: RATING_DESC) {
      id rating
      mediaRecommendation { id isAdult weightedScore popularity rankings { … } mediaListEntry { id status } ...MangaMedia }
    }
  }
  # … p1 to p9
}
```

- **Which manga it asks about** (the picks): read from the whole
  [MangaList](manga-list.md) collection in the [Apollo cache](../stores/apollo-cache.md),
  with no request. An entry counts when its [status](../concepts/list-status.md) is
  Reading, Rereading or Completed and it has chapters read. Entries the viewer scored
  8/10 or more in their [score format](../concepts/score-format.md) come first, by score;
  then the rest, last updated first (each chapter saved updates an entry). An entry
  scored below 8/10 is left out. At most 10; a manga in a custom list counts once.
  While the viewer's score format is unknown, scores are ignored.
- **One block per pick**: AniList's root `recommendations` take one `mediaId`, so each
  pick is an aliased `Page`, all in one request. Blocks past the picks are off
  (`@include`), never sent without a `mediaId`.
- **Filtered by AniList**: `onList: true` returns only manga not on the viewer's list
  (measured on 2026-12-01; AniList's schema describes it the other way round, and
  `onList: false` filters nothing). Planning entries can still come back.
  `rating_greater: 0` drops recommendations with no net votes; each block comes sorted
  by votes. AniList has no adult filter here.
- **On the device**: a suggestion leaves when its manga has a list entry (filed since
  the request, a Planning one AniList let through, or one saved from the rail) or is
  adult, as every Home section asks for non-adult manga. A manga suggested by several
  picks adds up their weighted votes: votes × the pick's score on its scale when it is
  high, × 0.8 when unscored. The pick that gives it the most is its reason ("214
  agree"). Ties go to the higher weighted score.
- **When it's sent**: cache first, keyed on the picks' ids. Reading a manga already among
  the 10 sends nothing; reading one that wasn't (or dropping or removing one) sends one
  request; so does a cold start without it cached.
- **Where it shows**: Home's *Read next* section (section id `because`), the first 20
  as wide cards, each with the manga's weighted score colored by AniList's bands (75 and
  up, 60 to 74, below 60), its members, its best all-time rank when in the top 100, and
  the reason ("You gave X a 9 · 214 agree", or "Because you read X"); and the search's
  *Recommended for you* (see [MangaSearch](manga-search.md)), the first 50.
- **Add to Planning** on a card or a cover's menu files it as Planning (see
  [SaveMangaTracking](save-manga-tracking.md)); the card leaves at once.
- Error toast: "Couldn't load Read next". A network error doesn't toast.
