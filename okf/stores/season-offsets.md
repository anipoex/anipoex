---
type: Persisted Store
title: Season offsets
description: A manga's prequels on AniList, and per source the chapters its page counts before this manga, so a sequel numbered on from its prequel reads in AniList's numbers.
resource: ../../src/features/manga/state/season-offsets.ts
tags: [sources, persistence, reading]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

Some sources carry a sequel on its prequel's page and keep counting: a third season that
AniList numbers from 1 lists as Chapter 82 onwards after a prequel of 81. Two stores turn
those numbers into AniList's.

- **Prequels** (key `prequels`): `{ [anilistId]: { id, titles, chapters }[] }`, the
  manga's prequels in print (a novel or an anime doesn't count), nearest first, up to three
  back and up to the first with no chapter total, which no page can be counted past: each
  one's AniList id, all its titles and its chapters. Kept from the manga's detail (the
  nearest comes with [MangaDetail](../operations/manga-detail.md), each one's own prequel
  with [Prequels](../operations/prequels.md)); none is kept for a manga whose nearest prequel
  has no total. A detail that stops short at a prequel the stored record has a total for (an
  older cache on this device) leaves the record as it is.
- **Chapter offsets** (key `chapter-offsets`): `{ [anilistId]: { [sourceId]: number } }`,
  the offset the user set for one source, 0 included, from the source row's
  *Chapter offset…*; *Use automatic* removes it, and with the manga's last one its record.
  The row offers *Chapter offset…* only for a manga with prequels kept or a source that
  already has one; with an offset the row reads "from ch. 82". The sheet says where its value
  comes from: "Automatic: …" (the page's title) or "Set by you".

A source's **offset** is its own when set; else, when its page's title equals a prequel's
(compared as when matching, an edition tag aside), the chapters of that prequel and of the
ones nearer than it, which the page holds before this manga's; else 0. A page under the
manga's own title starts at 1 and needs none.

With an offset, a [chapter](../concepts/chapter.md)'s number is the source's minus the
offset. Rows that fall below 1 (the prequel's own, a .5 extra between seasons, a prologue)
are the prequel's: shown read, numbered as unnumbered, never counted, continued from or
downloaded by Next, and finishing one never raises progress.

What reads chapter numbers reads these: the read rows, Continue, the reader's title and the
progress it saves, the [unread count](../metrics/unread-chapters.md), the
[probes](source-probes.md) a scan records (and so the picks, gaps and suspicious numbering),
Home's continue reading, the download picks and the new-chapter notifications. A change of
offset renumbers the stored probes from the stored chapter lists, with no read and their time
kept. A scan during which the manga's offsets changed (a source's offset, or its first
prequels kept) posts no new-chapter notification: a lowered offset raises every number with
no new chapter, and the numbers from before the scan are gone with the lists it replaced, so a
real new chapter found by that scan isn't notified either. A source with no stored list here
keeps its probe until read.

A read that finds only the prequel's chapters (none of this manga's), in a scan or on opening
the source, stored or fetched, is no match: its list isn't kept and the source is no longer the
manga's pick, with no message beyond the row's *no match*. A page picked by hand, or a source
whose offset the user set, stands: else a page found by a prequel's title would stay the
source's match, or a too-high offset would drop the source and the menu that undoes it. The prequel's chapters are left out of Download all and of what
counts as missing, and opening one saves no reading position.

Searching by title tries the prequels' titles last (two at most, the nearest's first),
matching only those, so a manga's own page always wins.

Both survive sign-out and [sync](sync-meta.md) per record, so a device that never opened
the detail numbers the page too.
