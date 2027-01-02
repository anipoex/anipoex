---
type: Persisted Store
title: Seen reach
description: Per manga, the furthest chapter this device's scans have seen and the source that had it; a new-chapter notification only tells of chapters past it.
resource: ../../apps/expo/src/features/manga/state/seen-reach.ts
tags: [sources, probes, notifications, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-02T00:00:00Z }
---

Key `seen-reach`: `{ [key]: { reach, source } }`. `reach` is the furthest chapter, in
AniList's numbers, that a source the manga can be read from reached at a scan on this
device, counting only chapters readable in order (it stops before a missing one); `source`
is the source that reached it.

A scan compares with the seen reach as it was when the scan started; only when the device
has none, or it no longer holds (below), with the reach of the [probes](source-probes.md)
it started with, at the reader's progress now. A new-chapter notification tells only of
chapters past that and past the progress. So a source that failed or found no match at the
last scan doesn't tell the same chapters again when it reads, a manga whose sources all
failed last time still notifies the next time, and chapters another device's scan found
first (probes it synced) are still told here. The manga's first match is never news.

Known limit: when the progress crosses a missing chapter, chapters past it that a scan had
seen but not counted (the seen reach stops before the gap) are told as new.

The seen reach rises as each source lands, and once a scan ends it takes the furthest reach
then. It is kept through its source's failure or no match, and given up when that source
stops counting: excluded, suspicious (far ahead of the others), no longer counted (a page
counted from 1 once a page AniList placed has matched, or one counted with another
[season offset](season-offsets.md) than the user's), or renumbered in that scan. A scan
started during another (a rescan of one source during a Scan all) doesn't tell what the
longer one already found, and ending first it never hides what the longer one tells.

A manga's entry is dropped when what counts changes outside a scan: its season offsets, an
exclusion or inclusion decided by hand ([source pins](source-pins.md)) or a page set by
hand ([manual matches](manual-matches.md)). The next scan then compares with its probes
only.

Kept on the device and never synced: each device notifies its own user, and a scan on a
device that can't notify (the desktop app) must not move a phone's.

`key` is the [manga key](../concepts/manga-key.md): an AniList manga's is its id, so
records stored before keys read unchanged.

## In the native apps

The same rules, key and shape, and never synced. Android, iPhone, iPad and Mac show a notification per manga, at most the 20 with the
newest chapters of a scan. A tap opens the manga, and opening its page takes the notification
away. A scan of one manga notifies only while the app is off screen: on screen, its card
already says it. Windows has no notification per manga, only how a scan or the downloads ended
while the window was behind. Where the system denies them, a scan moves the seen reach all the
same.
