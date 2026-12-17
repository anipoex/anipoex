---
type: Persisted Store
title: MangaUpdates series
description: What this device last read from MangaUpdates for each manga tracked from it.
resource: ../../src/features/trackers/mangaupdates/state/series.ts
tags: [persistence, mangaupdates, tracker, local-catalog]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-17T00:00:00Z }
---

Per [MangaUpdates series](../operations/mangaupdates-series.md) id: its title, other
titles, cover, type, year, genres, description, whether it is finished, chapters and page
link, with when it was read. Device only: the [local catalog](local-catalog.md) gist keeps
just the ids (`mangaupdates:<id>` entries), and every device reads the series itself.

- **Filled** in the background, one series at a time while online, for each tracked
  manga the device has never read (one synced from another device). Removed entries are
  skipped. A series MangaUpdates no longer answers for is tried once per session; being
  offline or MangaUpdates being busy waits for the next change or reconnect.
- **Until it is read**, the manga shows as "MangaUpdates <id>" with no cover.
- **Opening a series** (a search result or a tracked manga) reads it when the device has
  none or its copy is over a week old, and the detail's Refresh reads it again. A failed
  read keeps the old copy. A series that is not in your lists stays cached too.
