---
type: Domain Concept
title: Source probe
description: What one scan learned about one source for one manga, and the five outcomes it is classified into.
resource: ../../apps/expo/src/features/manga/utils/source-probe.ts
tags: [sources, probes]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-20T00:00:00Z }
---

A **probe** is what one scan learned about one [source](source.md) for one manga: its
latest chapter, chapter count, whether it matched, whether it errored (and then the
error's message), the whole chapter numbers missing below its latest (the newest 20, so
a gap after the reader's progress can count against it), the
[season offset](../stores/season-offsets.md) its numbers were counted with (and whether it
counted from 1 only because neither AniList nor the title could tell), the finished
manga's end it stopped at, if any, with the last whole chapter the page carries past
that end (what a [next season](../stores/next-seasons.md) counts from), and when it was
checked. Its fields match the record of the
[manga-source-updates plugin](https://github.com/Carloss616/seanime-extensions/tree/main/src/plugins/manga-source-updates),
so a probe can sync through its gist later; the error message, the missing numbers, the
offset, that flag, the end and the chapter past it are anipoex's own additions.

## How a probe reads

The source is searched for the manga by title, the same way picking a source
matches (see [chosen source](../stores/source-matches.md)), unless the user set its page by
hand ([manual match](../stores/manual-matches.md)), which is read instead; then its
[chapters](chapter.md) are read. A source that already found the manga
([its chapters](../stores/source-chapters.md) are kept) reads that page straight away, in
every kind of scan; only when that read fails or comes back empty is it searched again. A read that doesn't answer
in 3 minutes is *error*, not searched again. The latest chapter is the highest chapter number,
ignoring unnumbered rows. No matching title, or no chapters, is *no match*; a failure, a
search that doesn't answer in 30 s or chapters that don't in 3 minutes is *error*.

## The five outcomes

In order, the first rule that holds wins:

1. errored: *error*
2. no chapters: *no match*
3. `read > 0` and `read − latest ≥ 10`: *outdated* (the far-behind gap, 10 as in the plugin)
4. unread chapters above 0 (see [unread chapters](../metrics/unread-chapters.md)): *new*
5. otherwise: *up to date*

*Error*, *no match* and *outdated* are the bad outcomes that [auto-exclusion](source-exclusion.md) acts on.
