---
type: Derived Metric
title: Reading streak
description: The current streak, the last 14 days, the 8-week calendar and chapters per week, worked out from the viewer's AniList list activity.
resource: ../../src/features/stats/utils/reading-stats.ts
tags: [metrics, stats]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-06T00:00:00Z }
---

From the reads in [reading stats](../stores/reading-stats.md): manga list activities
with progress ("read chapter", "reread chapter") or a completion. Days and weeks are the
device's, in its time zone, and roll over at its midnight.

- **Chapters in a read**: its progress text, "40 - 46" is 7 and "46" is 1; "completed"
  has none. AniList merges close updates into one range, so the count is approximate.
- **Streak**: days in a row with a read, counted back from today. Today may still be
  empty: the streak through yesterday holds until the day ends. Only the current
  streak is shown. When the fetched reads end before the streak does, it shows as
  "N+ days", always plural.
- **Last 14 days**: whether each day, today included, has a read; spoken as "Read on 9 of
  the last 14 days".
- **Calendar** (Stats only): each day of the 8 weeks, Monday on top, shaded by chapters
  read; a day with only a completion counts as 1, so it still shows. Today is ringed,
  and the first Monday's date and "Today" sit under it. Its summary, "Read on 23 of
  the last 56 days, longest run 9 days", is the line under it, in place of the 14
  days', and what a screen reader hears.
- **Chapters per week**: chapters summed per week, Monday first, for the last 8 weeks;
  the current week so far is "This week" ("Now" under the charts), drawn in its own
  color. Spoken as a summary (total and busiest week) then each week, "Week of Nov 9:
  39 chapters".

Home's *Your reading* card shows the streak, chapters this week and the 14 days, and
opens Stats (`/stats`). The Stats screen adds the 8 weeks, the top genres
([ReadingGenres](../operations/reading-genres.md)) and a link to the viewer's full stats on
AniList.
