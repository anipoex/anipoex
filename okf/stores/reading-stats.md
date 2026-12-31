---
type: Persisted Store
title: Reading stats
description: The viewer's reads and top genres from AniList, kept per user so Home's card and the Stats screen show at once.
resource: ../../apps/expo/src/features/stats/state/reading-stats.ts
tags: [stats, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

Key `reading-stats`: `{ [userId]: { reads?, genres? } }`. Kept on this device only; it
is not synced.

| Field | Meaning |
|---|---|
| `reads.list` | Each read from [ReadingActivity](../operations/reading-activity.md), newest first: its time, the chapters it counts and the activity's id. |
| `reads.from` | The oldest moment fetched: every read after it is in the list, so a streak that reaches it isn't final, and a window that starts after it is covered. |
| `reads.to` | The newest activity seen: the next refresh asks from a day before it. |
| `genres.list` | The top genres from [ReadingGenres](../operations/reading-genres.md), with chapters read. |
| `genres.total` | All chapters read, all time: a genre's share of them. `null` when AniList answered without statistics, which still keeps for 12 hours; genres saved without the field are asked for again. |
| `reads.at`, `genres.at` | When each came from AniList; reads are fresh for 10 minutes, genres for 12 hours. |

Reads older than both the 56 days and the streak's end are dropped after each refresh.
Saved reads without `reads.to` (kept before reads had activity ids) are dropped on load.
Everything shown from it is worked out on the device ([reading streak](../metrics/reading-streak.md)).

The native apps keep the last account's only, in two values with times in seconds: `reading-stats`,
`{ user, from, to, at, reads: [{ id, at, chapters }] }`, and `reading-genres`,
`{ user, at, total, list: [{ name, chapters }] }`. They stay fresh as long, and drop the same reads.
