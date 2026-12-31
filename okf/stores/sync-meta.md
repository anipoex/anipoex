---
type: Persisted Store
title: Sync stamps
description: When each record of a synced store last changed, kept apart from the stores so sync can tell which copy is newer.
resource: ../../apps/expo/src/features/sync/state/sync-meta.ts
tags: [sync, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-15T00:00:00Z }
---

Key `sync-meta`: `{ [table]: { [recordKey]: { updatedAt, deletedAt? } } }`, times in epoch ms.

The synced stores and what one record of each is:

| Table | Store | A record |
|---|---|---|
| `settings` | [Settings](settings.md) | one section; `version` and `device` stay on the device |
| `matches` | [Chosen source](source-matches.md) | one manga |
| `manual-matches` | [Manual matches](manual-matches.md) | one manga on one source |
| `prequels` | [Season offsets](season-offsets.md) | one manga |
| `chapter-offsets` | [Season offsets](season-offsets.md) | one manga on one source |
| `sequel-marks` | [Next seasons](next-seasons.md) | one field of a sequel |
| `exclusions` | [Source exclusions](source-exclusions.md) | one manga on one source |
| `pins` | [Source pins](source-pins.md) | one manga on one source |
| `tracker-links` | [Tracker links](tracker-links.md) | one AniList manga on one tracking site |
| `probes` | [Source probes](source-probes.md) | one manga on one source |
| `search-history` | [Search history](search-history.md) | the whole list |
| `extensions` | [Extension installs](extension-installs.md) | one extension |
| `reading-positions` | [Reading positions](reading-positions.md) | one manga |

A source can fail on one device and work on another (its runtime, its network or DNS), so
what a device finds about reading a source stays on it, and only what it finds about the
source itself syncs. A device never publishes, and ignores in other devices' files: a probe
that failed, an exclusion for errors (`error-found`; the other reasons describe the source),
and a source a scan picked. A pick made by hand still syncs and replaces a scan's pick on
every device, however old. A removal of one of these records stays on its device too.

A record's key is its path in the store, joined by `/` (`21/<sourceId>`). Every change the
app makes stamps the records it touched, from the first launch on, whether a sync is
connected or not; removing a record leaves a stamp with `deletedAt` (a tombstone) so the
removal can travel too. A record never stamped (data from before stamps) counts as time 0.
Loading a store from storage and a sync writing what it pulled stamp nothing.

When two copies of a record meet, the newer stamp wins; on a tie, the one already synced
beats this device's, so a device that joins adopts what is there and adds only what it alone
has. Tombstones older than 90 days are dropped when a table is written out;
`reading-positions` drops its own after one day, and in every sync turns a record whose
chapter the manga's cached progress already reads into a removal stamped then, which the
other devices apply.

The native apps keep the dates in files of the app, a table each, and take part in the same
sync with `settings`, `matches`, `manual-matches`, `prequels`, `chapter-offsets`, `exclusions`,
`pins`, `probes` and `extensions`. The files of the other tables stay on the target untouched.
There a change is always dated later than what it replaces, so it wins even over a device whose
clock runs ahead, and a record written by a newer build that it can't read is kept and passed on
as it came.

On a native device's first sync with a gist, a section of the settings that both have is joined
instead of the newer replacing the other: the newer one's fields win, it takes those only the
older has, and the [repos](extension-repos.md) are those of both. So trying the app with one repo
before connecting doesn't take the others off every device; a repo removed while disconnected
comes back. From then on the newer section wins whole, as in the earlier apps.

Survives sign-out. Sync isn't tied to the AniList account: its files carry no user, and
none of its records belongs to one (settings, extensions, search history, and data per manga
kept by its [manga key](../concepts/manga-key.md), the AniList id for AniList manga, the same for every user), so signing in with another account keeps
them all. The chapter lists, cookies, the session and extension DNS never sync.
