---
type: Domain Concept
title: Continue reading
description: Home's section of Reading and Rereading mangas whose chosen source has chapters past the user's progress.
resource: ../../apps/expo/src/features/home/utils/continue-items.ts
tags: [home, sources, chapters]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-11T00:00:00Z }
---

**Continue reading** is the Home section of mangas the user can go on reading now. It
is built on the device, not asked of AniList. A manga shows when all of these hold:

1. It has a [chosen source](../stores/source-matches.md) with a match, and either that
   source's [stored chapters](../stores/source-chapters.md) for the matched page or a
   matched [probe](source-probe.md) of it (a list stored for a page the match pointed to
   before doesn't count).
2. Its [list entry](list-entry.md) is Reading or Rereading ([status](list-status.md)),
   with progress above 0 or a [reading position](../stores/reading-positions.md) for a
   chapter still unread. Completed, Paused, Dropped, Planning and mangas off the list
   never show, nor do they before their entry has loaded.
3. It has at least one whole [unread chapter](../metrics/unread-chapters.md), counted as
   the manga list's Unread filter counts it, or the position's chapter is in the stored
   list. A `.5` past the progress alone isn't one.

Each item shows that same unread count. Tapping it opens the reader at the chapter being
read when there is a [reading position](../stores/reading-positions.md), otherwise at the
first unread [chapter](chapter.md) of the stored list: the lowest unread number. The manga
detail's Continue picks its chapter the same way. When the stored list has no chapter
past the progress (not fetched on this device, or older than the probe), the item shows
without the play mark and opens the manga's detail instead; loading the detail stores the
list, and the item then continues.

The native apps have the detail's button only, not Home's section yet. With no source chosen it
reads *Pick a source*; with nothing read yet, *Start reading*.

Items are sorted by their newest stored chapter's upload date, newest first; those
without a stored list come last.

## Where it comes from

- The mangas: every one with a chosen source.
- Their status and progress: the whole list in the
  [Apollo cache](../stores/apollo-cache.md), which the list refresh keeps up to date. It
  is asked of AniList only when the cache doesn't hold it, as after a sign-in.
- Their unread count: the chosen source's probe, synced between devices, or the stored
  list when no probe matched.
- The chapter to open: the stored chapter list of the chosen source, read from the device.

## How fresh it is

As fresh as the last scan or detail load on any device for the count, and as the last
detail load on this one for the chapter to open. Nothing refreshes them in the
background, so a release nobody scanned or opened since doesn't show yet.
