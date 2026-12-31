---
type: Derived Metric
title: Read next
description: Suggestions from the manga the viewer read, out of the recommendations their cached details hold, with no request of its own; the year's top rated when there are none.
resource: ../../apps/expo/src/features/home/utils/read-next.ts
tags: [home, discovery, recommendations]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

Worked out on the device from two things already in the
[Apollo cache](../stores/apollo-cache.md): the whole [MangaList](../operations/manga-list.md)
collection and the recommendations each [MangaDetail](../operations/manga-detail.md)
brought. It sends no request.

- **Candidates**: the entries whose [status](../concepts/list-status.md) is Reading,
  Rereading or Completed and that have chapters read. Entries the viewer scored 8/10 or
  more in their [score format](../concepts/score-format.md) come first, by score; then
  the rest, last updated first (each chapter saved updates an entry). An entry scored
  below 8/10 is left out. At most 50; a manga in a custom list counts once. While the
  viewer's score format is unknown, scores are ignored.
- **Picks**: the first 10 candidates whose detail is cached, so whose recommendations
  are known. A manga becomes one once its detail is opened on this device, by the detail
  screen or the reader; a detail cached before recommendations were asked for fetches
  once more when opened.
- **Recommendations** of a pick: AniList's top 10 by votes, each with what the search
  filters and sorts by. One with no net votes, already on the viewer's list (filed since,
  a Planning one included), adult or a novel is left out.
- **Ranking**: a manga suggested by several picks adds up their weighted votes: votes ×
  the pick's score on its scale when it is high, × 0.8 when unscored. The pick that gives
  it the most is its reason ("214 agree"). Ties go to the higher weighted score.
- **Where it shows**: Home's *Read next* section (section id `because`), the first 20 as
  wide cards with the manga's [community stats](../concepts/community-stats.md) and the
  reason ("You gave X a 9 · 214 agree", or "Because you read X"); and the search's
  *For you* (see [MangaSearch](../operations/manga-search.md)), all of them.
- **No picks** (no detail opened yet, nothing read, or signed out): the section shows
  the current year's top rated manga instead, the search for format manga, that year and
  the weighted score sort, with "Top rated in 2026" on each card (the year when it
  shows, not when the app started) and, signed in, "Open a manga you read to get picks
  for you" under the title. *See all* opens that same search.
- **Add to Planning** on a card or a cover's menu files it as Planning (see
  [SaveMangaTracking](../operations/save-manga-tracking.md)); the card leaves at once.
- Error toast, for the top rated fallback only: "Couldn't load Read next". A network
  error doesn't toast.

The native apps work it out the same way. A pick is a manga whose detail was opened in them since
they ask for recommendations, and *See all* opens *For you*, or the top rated search when there are
no picks.
