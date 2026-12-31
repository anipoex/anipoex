---
type: Domain Concept
title: Chapter
description: A chapter row on the manga detail screen, read from the matched manga in the chosen source.
tags: [reading, sources]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-18T00:00:00Z }
---

A **chapter** row has an `id` (the chapter's url in the source), a `number`, a `title`
(the source's chapter name), a release `date` (empty when the source gives none) and
the `scanlator` that translated it (none when the source doesn't say). A source may also
keep its own data on the chapter (its *memo*, never shown); opening the chapter hands it
back to the source, which may need it to find the pages.
The detail lists the chapters of the manga [matched](../stores/source-matches.md) in the
chosen [source](source.md), in the order the source answers. The list is
[stored](../stores/source-chapters.md) per source once loaded and never expires: it is
fetched only when that source has no stored list for the manga, and again on refresh (a
failed refresh keeps the rows and says so); an excluded source loses its list.

- **Number**: the source's own; when it gives none (`-1`, or any lower number but -2) it is read the way
  [Mihon reads it](https://github.com/mihonapp/mihon/blob/main/domain/src/main/java/tachiyomi/domain/chapter/service/ChapterRecognition.kt)
  today, over the whole chapter list, so a source shows the same numbers in both apps:
  - each name, without the manga title, gives the number after "ch." or else the first
    one, ignoring volume, season and version markers ("Capítulo 51" is 51, "Vol.2 Ch.10"
    is 10); extra adds .99, omake .98 and special .97, and a letter a–i or a part up to
    Part IX adds tenths only when the number has no decimals (19a and "Chapter 12 Part 3" are 19.1
    and 12.3, but 1.5a stays 1.5);
  - a number shared by every name in a group of at least three that differ only in their
    numbers is ignored (the 2 of "Group 2 Chapter 386"), unless it follows a chapter or
    episode word ("ch", "chap", "chapter", "ep", "episode", with or without a dot) or "#";
    a chapter url the source repeats counts once, as its first occurrence;
  - a row with no number between two numbered ones within the same volume fills the gap
    (2, ?, 4 gives 3; 10, Bonus, 11 gives 10.5); after the newest chapter only bonus rows
    are numbered (100, Afterword gives 100.5); before the oldest only a prologue, as 0.

  A negative number the source gives on purpose (like -2) is kept. With no number at all
  the row stays `-1`; a row with a negative number is never dimmed as read.

  On a page that numbers a sequel on from its prequel, the number is AniList's: the source's
  minus the page's [season offset](../stores/season-offsets.md) (Chapter 121 after a prequel
  of 81 is 40). The row keeps the source's name, and its meta reads "c.40 on AniList".
- **Prequel's**: on such a page, a row that falls below 1 is the prequel's: dimmed as read,
  numbered `-1`, and never counted or continued from. These rows sit in a group, *Earlier
  seasons · N*, closed by default; the chapter count beside the list covers this manga's only.
- **Being read**: the row of the chapter a [reading position](../stores/reading-positions.md)
  saved, in the same source, shows "Page N of M" beside its date, and opening it starts
  at that page.
- **In the reader**: the pages go down in one strip. Its end is reached with every page on screen
  drawn or failed, as long as one could be read: a missing image doesn't keep the chapter unread. After the last one it says what was saved, with
  Undo, and offers the next chapter: the lowest number above this one, by the same scanlator when it
  has it; for a chapter without a number, the row above it. In the native apps the row Continue
  opens also says *Next*.
- **Read**: a row whose number is at or below the [list entry](list-entry.md)'s
  progress (AniList progress counts the last chapter read) is dimmed; with progress 0
  nothing is read.
- **Unread count**: in the manga list, a card shows how many chapters are left, as a badge
  in the cover's top-right corner, only when the manga has a chosen source whose
  [stored list](../stores/source-chapters.md) is for its matched page. It counts the
  distinct numbers of the rows not read (a chapter two scanlators uploaded counts once);
  rows without a number don't count. 0 shows a neutral badge (up to date); no badge means
  the manga has no chosen source (or no list yet). It follows the stored list, so
  a scan or a refresh updates it; the list itself never asks the source.
- **Total**: the manga's `chapters` count; when AniList has none, the number of rows listed.
- **Empty states**: no source picked asks to pick one; a manga the source doesn't have
  says so ("No match"); a failed load shows the error (a source whose search doesn't answer
  in 30 s, or its chapters in 3 minutes, has failed: some build the list slowly); a source
  that answers with no chapters says none are available. While
  the source is searched or the chapters load, a loader shows instead.

Chapter numbers are what [list entry](list-entry.md) progress counts.
