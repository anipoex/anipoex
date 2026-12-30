---
type: Derived Metric
title: Unread chapters
description: The +N a source shows, how many whole chapters past the user's progress it can be read to in order, and when another source is ahead.
resource: ../../apps/expo/src/features/manga/utils/source-classify.ts
tags: [metrics, sources]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-20T00:00:00Z }
---

The `+N` a [source](../concepts/source.md) shows is `max(0, floor(latest − read))`, where
`read` is the [list entry](../concepts/list-entry.md)'s progress (null counts as 0) and
`latest` is the source's [probe](../concepts/source-probe.md), cut at the first whole chapter
it lacks past `read`: what can be read in order, the same count that ranks sources.

| Read | Latest | Shown |
|---|---|---|
| 363 | 374.5 | +11 |
| 18 | 18.5 | +0 |
| 20 | 18 | +0 (the count is never negative; the source sheet shows `-2`, below) |
| 124 | 133, lacking 129–132 | +4 (it stops at 128) |

On a page that numbers a sequel on from its prequel, `latest` and the gaps are in AniList's
numbers, past the page's [season offset](../stores/season-offsets.md), so they compare with
the progress and with sources that start the sequel at 1.

It floors because a `.5` release isn't a whole unread chapter. The cut at a gap is
anipoex's own; the plugin counts to `latest`. A probe from before gaps were recorded counts
to `latest`.

The manga list's badge is the chosen source's `+N`, the same number its row shows, so it
changes at once when another source is chosen; with no matched probe for it, `latest` is the
last chapter of its stored list. With no source chosen, it is the newest readable source's `+N`
(matched, not excluded, not failing, numbering not suspicious), so a device that got another's probes by
sync shows it before the manga is opened. A manga whose source the user deselected has none. Home's [continue reading](../concepts/continue-reading.md)
shows the same number as the badge.

The native apps count the same, without season offsets, and show it on the library's cards and rows,
in the *Unread* filter and in the sort by unread. They have no continue reading yet.

## Another source ahead

With a source chosen, another source is ahead when it has new chapters only it holds: its
latest, cut at its first gap as above, is at least one whole chapter past both the chosen
one's (cut the same way) and the progress,
`floor(other − max(chosen, read)) ≥ 1`, so 140.5 against 140 isn't, and nor is a source whose
extra chapters were already read. Only installed
sources that are readable count (matched, not excluded, not failing, numbering not
suspicious), by the last scan's probes; it clears on switching to that source, or when the
chosen one catches up.

| Where | What it shows |
|---|---|
| Manga list card | A green dot inside the neutral `0` badge, only at 0 unread; spoken as "another source has N more chapters". A `+N` card shows nothing more. |
| Manga detail | A green dot on the source picker's chevron, whose menu holds Open website, then the first five other readable sources furthest first, each with a `c.{latest}` badge and its `+N` when anything is unread there, green where ahead, and always More sources… (the source sheet). |

## What a source row shows

The status, then `· c.{latest}` (`c.{latest}?` when the numbering is suspicious), then
`· {age}`.

| Status | Meaning |
|---|---|
| not scanned | No probe yet. |
| scanning | A scan is reading it now. |
| error | The last probe failed. |
| no match | The source has no title equal to the manga's. |
| +N | The unread count; amber when suspicious, blue when behind past the gap (outdated), green when above 0, grey otherwise. |
| -N | Behind the progress but within the gap (10): the chapters read that it lacks, `ceil(read − latest)` (190 read on 189.5 is `-1`). Amber. Only in the source sheet; the manga list's badge stays at 0. |

## Suspicious numbering

A matched source whose latest chapter is more than 20 chapters above the median latest of
at least two other matched, non-excluded sources is flagged. It is an anipoex addition, not
in the plugin. It is computed over all available sources regardless of the search, and it
is only a hint: it never excludes a source by itself.

## Age

How long ago the probe ran: `now` (under a minute), `{m}m` (under an hour), `{h}h` (under a
day), else `{d}d`, floored.
