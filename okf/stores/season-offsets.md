---
type: Persisted Store
title: Season offsets
description: A manga's prequels on AniList, and per source the chapters its page counts before this manga, so a sequel numbered on from its prequel reads in AniList's numbers.
resource: ../../apps/expo/src/features/manga/state/season-offsets.ts
tags: [sources, persistence, reading]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-03T00:00:00Z }
---

A diagram of this flow, with worked examples: [season-offset.md](../../docs/season-offset.md).

Some sources carry a sequel on its prequel's page and keep counting: a third season that
AniList numbers from 1 lists as Chapter 82 onwards after a prequel of 81. Two stores turn
those numbers into AniList's.

- **Prequels** (key `prequels`): `{ [key]: { start?, chapters?, sequel?, prequels: {
  id, titles, chapters, start?, end? }[] } }`: the manga's own start date (ms) and, once it
  is finished, its chapter total, with `sequel` when AniList lists a sequel in print (a novel
  or one-shot doesn't count); and its prequels in print, nearest first, up to three back and
  up to the first with no chapter total, which no page can be counted past: each one's AniList
  id, all its titles, its chapters and its start and end dates. A record kept by the first
  build, the bare list of prequels, reads as `{ prequels }`. A novel, an anime or a one-shot doesn't
  count, nor a "prequel" that started after the manga it precedes (a spin-off set earlier, as
  an origin story told later). Kept from the manga's detail (the
  nearest comes with [MangaDetail](../operations/manga-detail.md), each one's own prequel
  with [Prequels](../operations/prequels.md)); none is kept for a manga whose nearest prequel
  has no total. A detail that stops short at a prequel the stored record has a total for (an
  older cache on this device) leaves the record as it is. A finished manga with a sequel
  keeps its record with no prequels too, for its total alone (its end, below).
- **Chapter offsets** (key `chapter-offsets`): `{ [key]: { [sourceId]: number } }`,
  the offset the user set for one source, 0 included, from *Chapter offset…*;
  *Use automatic* removes it, and with the manga's last one its record.
  The row offers *Chapter offset…*, and so does the detail's source menu for the selected
  source, only on a matched page of a manga with prequels kept or a source that already
  has one. The sheet says where its value comes from: "Automatic: …" with the reason below,
  or "Set by you". The row itself doesn't show the offset: while the selected source has one,
  the source sheet's header says "This season starts at chapter 82" under its status, in the
  warning color with an info icon; it opens the platform's info popover,
  which says some sources keep counting from the earlier season and points to *Chapter
  offset…*.

There is no setting to turn the automatic offset off for every manga: the user decided so on
2026-12-03. A source that numbers its own way takes an offset by hand.

A source's **offset** is its own when set; else it comes from AniList and the page's own
whole chapter numbers, whatever the page is called. The candidates are 0 and each running
total of the prequels' chapters (81, then 81 + 40, …):

1. **AniList gives a count** of this manga's chapters by now: its total once finished;
   while it runs, the time since it started at the nearest prequel's own pace (its chapters
   over its run from start to end, so a hiatus between seasons doesn't count). Each total
   below the page's last chapter is weighed by how near it leaves that chapter to the count
   (as a ratio), and so is 0. A total wins only by a clear margin over 0: about 10% nearer
   for a finished season's exact total, half again for a running season's guess: "numbering
   continues from …". Else the page starts at 1: "numbering starts at 1 here", a page listed
   from a late chapter included. The first total the page doesn't pass is a candidate only
   when the page ends within 5% of it: the page is that prequel's alone (no match), "this
   page ends where … does". The page's title plays no part, but for one case: when no
   total wins (the count fits both, as 1–81 against a prequel of 81 and a season of 85), a
   page that ends within 5% of a prequel's total and carries that prequel's title is that
   prequel's. Against a finished season's exact total, only a page that ends nearer the
   prequel's total than the season's: 1–78 against a prequel of 81 and a season of 78
   starts at 1, whatever its title.
2. **No count** (no start date, or a prequel with no end date), **or a guess that fits
   nothing** (a running season's page that would start at 1 although 1 misses the guess by
   more than 3×, as a 1–30 page twelve days into a season): a page whose first chapter is
   past a total counts on from the largest such total ("AniList can't tell, and this page
   starts after …"); else a page under a prequel's title (compared as when matching, an
   edition tag aside) takes that prequel's total ("… carries …'s title"), unless it ends
   short of a guess (a source behind on a running season, 1–15 of about 60); any other
   starts at 1, and the sheet says AniList can't tell yet. While a page AniList placed has matched,
   such a page counts for no pick, `+N`, switch-source hint or new-chapter notification.

A page whose offset reaches its last chapter holds only earlier seasons: once scanned, its
row says "only earlier seasons" and its sheet "Nothing here is this season yet.", on every
platform.

Source upload dates are no signal: sources re-upload whole lists at once.

A known limit: against a running season's guess, a sequel's page under the series' shared
title that ends within 5% of the prequel's total reads as the prequel's page, and the source
is dropped as no match. An offset set by hand on the source brings it back.

With an offset, a [chapter](../concepts/chapter.md)'s number is the source's minus the
offset. Rows that fall below 1 (the prequel's own, a .5 extra between seasons, a prologue)
are the prequel's: shown read, numbered as unnumbered, never counted, continued from or
downloaded by Next, and finishing one never raises progress.

What reads chapter numbers reads these: the read rows, Continue, the reader's title and the
progress it saves, the [unread count](../metrics/unread-chapters.md), the
[probes](source-probes.md) a scan records (and so the picks, gaps and suspicious numbering),
Home's continue reading, the download picks and the new-chapter notifications.

Each probe keeps the offset its numbers were counted with. For a manga with prequels kept,
a probe with none (counted before probes kept it, or synced from such a device), or with
another than the one the user set, is left out of the picks, auto-pick, `+N` and the
switch-source hint, and its row reads *not scanned* until a read counts it again. A change of
offset renumbers a probe from this device's stored list only when that list, counted with
the probe's own offset, gives back exactly its numbers, with no read and its time kept; a
probe with no offset that the current offset already gives back takes that offset. Any other
(a synced probe, a list that changed since) waits for its next read. A scan posts no
new-chapter notification and no `+N` jump for a source whose offset changed since its last
probe, nor for any source when the manga's offsets changed during the scan: a lowered offset
raises every number with no new chapter.

A read that finds only the prequel's chapters (none of this manga's), in a scan or on opening
the source, stored or fetched, is no match: its list isn't kept and the source is no longer the
manga's pick, with no message beyond the row's *no match*. A page the user picked by hand,
or a source whose offset the user set, stands: else a too-high offset would drop the source
and the menu that undoes it. A page the app matched by title on its own is no pick by hand:
it is dropped, with its kept list and that match. The prequel's chapters are left out of Download all and of what
counts as missing, and opening one saves no reading position.

A finished manga whose sequel AniList lists ends at its chapter total: rows past it (82 and
up after a total of 81) are the sequel's, carried on the same page. A .5 belongs to the
chapter below it, so 81.5 is still this manga's: an unread extra that Continue offers even
on a completed 81/81 entry (decided by the user on 2026-12-03). Without a known sequel, chapters past the
total are this manga's own (extras, split chapters or a wrong total) and count as any other.
The sequel's rows are shown unread under a closed "Next season" group above the chapters,
mirroring "Earlier seasons", and like the prequel's they are numbered as unnumbered: left
out of `+N`, Continue (and its order on Home), Download all, what counts as missing and the
new-chapter notifications. Opening one saves no reading position, and a position saved on
one before the end was known doesn't lead Continue.

Only the manga's detail sets the end, from what it fetches from AniList: the total and the
sequel come with [MangaDetail](../operations/manga-detail.md), so it costs no request. A scan
never writes it: its list is read from the cache and can be older than the detail, and
writing both ways flipped the end back and forth. A manga whose total or status changed on
AniList keeps its old end until its detail is opened on some device (the record syncs).

Each [probe](source-probes.md) keeps the end it was counted with, and a change of the end
(a total corrected, the manga running again) recounts it from this device's stored list, as
a change of offset does. A probe with no list here stops at the end (its gaps and count past
it dropped), so a page carrying the sequel never reads as further ahead; it waits for its
next read when the end moves on.

What the page carries past the end is how the app finds the sequel to suggest: its
detail card, the scan's notice and Home's *New seasons* ([next seasons](next-seasons.md)).

Searching by title tries the prequels' titles last (two at most, the nearest's first),
matching only those, so a manga's own page always wins.

Both survive sign-out and [sync](sync-meta.md) per record, so a device that never opened
the detail numbers the page too.

The native apps keep both in one JSON file each, with the same shape and the same rules. Their
Continue and saved page leave the other seasons out. Nothing in them suggests the sequel yet, and
they have no downloads or notifications to leave those out of.

`key` is the [manga key](../concepts/manga-key.md): an AniList manga's is its id, so
records stored before keys read unchanged.
