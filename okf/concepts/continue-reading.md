---
type: Domain Concept
title: Continue reading
description: Home's section of Reading and Rereading mangas whose chosen source has chapters past the user's progress.
resource: ../../src/features/home/utils/continue-items.ts
tags: [home, sources, chapters]
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-05T00:00:00Z }
---

**Continue reading** is the Home section of mangas the user can go on reading now. It
is built on the device, not asked of AniList. A manga shows when all of these hold:

1. It has a [chosen source](../stores/source-matches.md) with a match, and that source's
   [stored chapters](../stores/source-chapters.md) are for the matched page (a list stored
   for a page the match pointed to before doesn't count).
2. Its [list entry](list-entry.md) is Reading or Rereading ([status](list-status.md)),
   with progress above 0 or a [reading position](../stores/reading-positions.md) for a
   chapter still unread. Completed, Paused, Dropped, Planning and mangas off the list
   never show, nor do they before their entry has loaded.
3. At least one stored chapter is past that progress, or the position's chapter is in the
   stored list.

Items are sorted by their newest chapter's upload date, newest first. Each shows how many
stored chapters are past the progress (counted over the list, unlike a probe's
[unread chapters](../metrics/unread-chapters.md)), and tapping it opens the reader at the
chapter being read when there is a [reading position](../stores/reading-positions.md),
otherwise at the first unread [chapter](chapter.md): the lowest unread number. The
manga detail's Continue picks its chapter the same way.

## Where it comes from

- The mangas: every one with a chosen source.
- Their status and progress: the whole list in the
  [Apollo cache](../stores/apollo-cache.md), which the list refresh keeps up to date. It
  is asked of AniList only when the cache doesn't hold it, as after a sign-in.
- Their chapters: the stored chapter list of the chosen source, read from the device.

## How fresh it is

Only as fresh as the stored lists: the last time the manga's detail loaded its chapters
or a scan probed its sources. Nothing refreshes them in the background, so a release
the user hasn't opened the manga or scanned since doesn't show yet.
