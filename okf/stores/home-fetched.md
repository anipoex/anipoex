---
type: Persisted Store
title: Home fetched
description: When each Home section last came from AniList, so only stale sections are asked for again.
resource: ../../apps/expo/src/features/home/state/section-refresh.ts
tags: [home, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-03T00:00:00Z }
---

Key `home-fetched`: `{ [sectionId]: time }`, the last time each [Home section](../operations/home-sections.md)
came from AniList. Kept on this device only; it is not synced.

- **Fresh for**: catalog sections (Trending, Popular releasing, New this year, Top rated,
  Manhwa, genres) 12 hours; the viewer's Planning, Following, Reading now on AniList and
  Your reading 10 minutes.
- **Checked** when Home shows, when the app comes back and when the connection returns,
  after the [pending changes](pending-progress.md) are sent. Only a stale section, one
  the cache lacks, or one that failed is asked for again, each in a request of its own.
- **Three at a time**, in the order Home shows them.
- **A failed section** keeps its old time and waits a minute before it is asked for
  again, unless the user taps Try again or the connection returns.
- **AniList's rate limit** (a 429) stops every background request, the queued sections
  and the [pending changes](pending-progress.md) alike, until AniList's wait ends; then
  the rest are asked for.

The native apps keep the same record and the same times. They check when Home shows and when the
app comes back, but not when the connection returns: a section that failed waits for either, or for
*Try again*.
