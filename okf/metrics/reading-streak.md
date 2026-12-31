---
type: Derived Metric
title: Reading streak
description: The current streak, the last 14 days and the Stats screen's week and month figures, each against the period before, worked out from the viewer's AniList list activity.
resource: ../../apps/expo/src/features/stats/utils/reading-stats.ts
tags: [metrics, stats]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

From the reads in [reading stats](../stores/reading-stats.md): manga list activities
with a chapter number in their progress ("read chapter", "reread chapter") or a
completion. Days are the device's,
in its time zone, and roll over at its midnight.

- **Chapters in a read**: its progress text, "40 - 46" is 7 and "46" is 1; "completed"
  has none. AniList merges close updates into one range, so the count is approximate.
- **Streak**: days in a row with a read, counted back from today. Today may still be
  empty: the streak through yesterday holds until the day ends. When the fetched reads
  end before the streak does, it shows as "N+ days", always plural.
- **Last 14 days**: whether each day, today included, has a read; spoken as "Read on 9 of
  the last 14 days".
- **Chapters this week** (Home): chapters since Monday.

The Stats screen shows a **period**: Week, the last 7 days with today, or Month, the
last 28. Each figure is compared with the same number of days just before it, so Month
needs 56 days of reads. Its range shows as "Dec 1 – Dec 7, 2026".

- **Chapters**: chapters read in the period. Its change is a percent; "New" when the
  period before had none, "Same" when it rounds to 0.
- **Days read**: days with a read, out of the period's days. Its change is in days.
- **Finished**: completions in the period. Its change is a count.
- **Streak**: the current streak, with "Best N", the longest run of days in a row in the
  56 days (never less than the current one).
- **Chapters chart**: the period against the one before, a bar pair per day for Week and
  per 7 days for Month. Its series are "Last 7 days" and "7 days before" (28 for Month;
  rolling days, not Home's week from Monday). Spoken as a summary, "Chapters, last 7
  days: 22; the 7 days before: 45", then each day or block.

Home's *Your reading* card shows the streak, chapters this week and the 14 days, and
opens Stats (`/stats`). The Stats screen adds the period figures, the top genres
([ReadingGenres](../operations/reading-genres.md)) with each one's share of all chapters
read, the five entries most recently updated in the viewer's list (from the cached
[MangaList](../operations/manga-list.md) collection, no request of its own), and a link
to the viewer's full stats on AniList.

The native apps show the same card and the same Stats screen, opened from the card or from Settings,
whose row says the streak.
