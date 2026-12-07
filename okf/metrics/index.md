# Metrics

Figures computed on the device from AniList data, each in one pure function with
`bun test` coverage.

* [List counts](list-counts.md) - Entries per list status, null until loaded, custom lists excluded.
* [Reading progress](reading-progress.md) - The `c.12/40` caption, its spoken form and the bar fraction.
* [Unread chapters](unread-chapters.md) - The `+N` a source shows: whole chapters past the user's progress readable in order, and when another source is ahead.
* [Reading streak](reading-streak.md) - The current streak, the last 14 days and the Stats screen's week and month figures, from the viewer's list activity.
* [Read next](read-next.md) - Home's suggestions from the manga the viewer read, out of cached details' recommendations; the year's top rated without them.
