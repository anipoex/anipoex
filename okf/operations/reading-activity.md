---
type: GraphQL Query
title: ReadingActivity
description: The viewer's manga list activity between two dates, newest first, for the reading streak and the Stats screen's week and month figures.
resource: ../../apps/expo/src/features/stats/graphql/reading-stats.gql
tags: [stats, activity]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

```graphql
query ReadingActivity($userId: Int!, $since: Int!, $until: Int!) {
  Page(perPage: 50) {
    pageInfo { hasNextPage }
    activities(userId: $userId, type: MANGA_LIST, createdAt_greater: $since,
               createdAt_lesser: $until, sort: ID_DESC) {
      ... on ListActivity { id status progress createdAt }
    }
  }
}
```

- **Asks for** each list activity's id, time, `status` text and `progress` text; an
  activity with a chapter number in its progress (a read or a reread) or a completion
  counts as a read
  ([reading streak](../metrics/reading-streak.md)). Not `User.stats.activityHistory`:
  deprecated, and it mixes in anime.
- **Pages by time, not by number**: each next page asks for what's older than the last
  activity seen (`until`), so a read posted meanwhile can't shift a page. It takes that
  last second again, since activities sharing a second can span two pages.
- **Only what's new**: with saved reads, a refresh asks from a day before the newest
  saved activity (AniList folds a quick next read into the last activity, which
  changes it) and merges the answer by id. The window the reads already reach back to
  is kept, so Home's refresh never shrinks what Stats fetched. After a break longer
  than the window (that day before the newest read falls outside it), paging the gap
  would cost more than starting over, so the refresh asks cold. Reads saved before they
  carried activity ids (no newest-activity time) are dropped when they load and fetched
  again.
- **Window**: what the Home card or the Stats screen shows (14 days, or the 56 days a month
  and the month before it take), always paged in full. Behind it, up to a year more, read only while the
  streak still runs, at most 10 pages: a longer streak shows as "N+ days".
- **Each page is one request** against AniList's per-minute limit (complexity is far
  below 500: one root field, five scalar fields). Sent by the Stats screen when it shows
  and by the Home card on Home's refresh rules ([Home fetched](../stores/home-fetched.md)),
  each at most every 10 minutes; Home and Stats asking at once share one run. Measured on
  2026-12-07: a cold Stats visit 6 requests with genres, a Home return after 10 minutes 1,
  Stats after Home's 14 days 4. Genres keep for 12 hours, so a Stats visit after 10
  minutes costs the reads alone.
- **Never cached** and **silent**: the reads go to [reading stats](../stores/reading-stats.md);
  a failure shows the screen's own error, and while AniList asks every request to wait
  (a 429) the Stats screen waits too before asking.

The native apps ask it the same way: 14 days for Home's card and 56 for Stats, each with the streak
behind them, and share the answer.
