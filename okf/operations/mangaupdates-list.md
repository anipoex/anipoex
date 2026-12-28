---
type: REST Request
title: MangaUpdates list
description: Reading and writing one series on the user's MangaUpdates lists, and what each field becomes there.
resource: ../../apps/expo/src/features/trackers/mangaupdates/list.ts
tags: [mangaupdates, tracker, list-entry]
generated: { by: claude-code/claude-opus-5-6, at: 2026-12-23T00:00:00Z }
---

Signed-in requests, with the [account](../stores/mangaupdates-account.md)'s token and the
[rules every MangaUpdates request follows](mangaupdates-series.md). One series each.

- **Read**: `GET /lists/series/{id}`; a `404` means it is in none of the user's lists.
- **Add**: `POST /lists/series`. **Change**: `POST /lists/series/update`, only when the
  list or the chapter differs.
- **Remove**: `POST /lists/series/delete`. The rating stays.
- **Rating**: `GET`, `PUT` or `DELETE /series/{id}/rating`, apart from the list; a `404`
  means none. A `PUT` of 75 was seen to answer `400`; 7.5 was accepted.

A chapter change was seen to reset the series' `time_added` there to that moment.

# Fields

| anipoex | MangaUpdates |
|---|---|
| Reading, Rereading | Reading list (`read`, 0) |
| Planning | Wish list (`wish`, 1) |
| Completed | Complete list (`complete`, 2) |
| Dropped | Unfinished list (`unfinished`, 3) |
| Paused | On hold list (`hold`, 4) |
| Progress | Chapter |
| Score | Rating, 0 to 10 with one decimal; none clears it |

Coming back, the Reading list reads as Reading. A series in a list the user made stays
there while that list is of the right kind; only its chapter changes. The volume goes
back as it was read. Dates, notes and custom lists have no place there.
