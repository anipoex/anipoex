---
type: Persisted Store
title: Source probes
description: What the last scan learned about each source for each manga.
resource: ../../apps/expo/src/features/manga/state/probes.ts
tags: [sources, probes, persistence]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-20T00:00:00Z }
---

Key `source-probes`: `{ [key]: { [sourceId]: probe } }`, one [source probe](../concepts/source-probe.md)
per source, written as each one lands.

Probes are written when the user scans (the refresh button for every source, Rescan
for one; Include, Retry auto-excluded and Reset all scan too), up to 10 sources at once,
and whenever the chosen source is read outside a scan: picking it or a refresh records
what came back (its chapters, no match, or an error), the same probe a scan would write;
opening the sheet never probes. Rescans of different sources run together; while a source is being probed it shows
*scanning…* and offers Stop (beside its spinner, or in place of Rescan or Include in the iOS menus). An excluded row being
probed shows that in place of Include, which waits only for that source's own probe. Scan all only starts when
no scan runs. Each source is judged as its probe lands, not when the whole scan ends. Stop drops that source from the scan, which goes on without it: its last probe
stays and its exclusion doesn't change; the source's own call still runs out in the
background. Closing the sheet doesn't stop a scan. Android, iOS and
desktop probe; the web app in a browser doesn't.

A Reading scan (the Reading list's header) runs each Reading manga's own Scan all, never-probed
and then the stalest first. The next manga starts once the one before is down to its last 2 sources, up to four at once,
and a source is read for one manga at a time. Each manga is taken from the queue as it starts, so while the scan runs Activity can move a queued manga to the front or drop it from this run. A source whose read runs past "Skip slow sources" in Settings (1 minute by default; Off never skips) is stopped there (its last probe
stays) and left out of the rest of the run, unless the user retries it from Activity: then it is read again, with no time limit, for each manga it was left out of, after the rest of the queue; a read that iOS suspended in the background gets a fresh window once the app is back. Unless the user picks "Rescan everything", it skips sources probed within the last 60 minutes
and sources that found no match within the last 7 days. It ends with one summary toast: where a Stop came, how many manga
have new chapters, how many sources it picked and how many manga it skipped as checked recently, which sources it skipped as slow (zeros left out), with
*Undo picks*, which restores only the picks that are still the scan's own. A manga counts as having new chapters when any source it can be read from is ahead
of the user's progress, picked or not.

An error probe keeps what the source threw. A row with one, available or excluded, offers
**See error** in its menu (the ⋯ button, the iOS context menu or the Android long-press),
which shows the message with Rescan, or Include on an excluded row. Probes from before
the message was kept have none and offer nothing until the next read.

Mirrors the plugin's `probes` map and its gist file `seanime-msu-probes.json`. Survives
sign-out and [syncs](sync-meta.md), except a probe that failed, which stays on its device.

The native apps keep them in one JSON file with every manga's, so a scan writes it about every 17
seconds and once more as it ends: an app killed midway loses at most that. They scan one manga from
its source sheet or its card, 3 sources at once, and all of Reading or a selection with the rules
above. Their Activity retries a skipped source, reorders the queue and stops a manga or one of its sources.

Off screen, a scan goes on. Android keeps it with a notification that shows its progress and a
Stop button, up to 6 hours a day since Android 15. An iPhone or iPad shows it in a Live Activity and gives it
about half a minute, or as long as it lets a task the user started run since iOS 26; then the
Live Activity says it paused, and the scan goes on when the app is opened. Mac and Windows don't
limit it, and show its progress on the app's icon.

When a source fails and the device has no connection, the scan stops there, says so once and
writes nothing for that source.

`key` is the [manga key](../concepts/manga-key.md): an AniList manga's is its id, so
records stored before keys read unchanged.
