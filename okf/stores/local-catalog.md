---
type: Persisted Store
title: Local catalog
description: The device's copy of the shared local catalog gist, read whole, and how its last sync went.
resource: ../../src/features/local-catalog/state/local-catalog.ts
tags: [sync, persistence, local-catalog]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-17T00:00:00Z }
---

Key `local-catalog`: `{ docs?, etag?, name?, dirty, retryAt?, lastSync?, error? }`.

`docs` holds the gist's catalog and progress files as last read, plus what this device
last saw of each entry, so a merge tells a removal elsewhere from an addition here. It is
read and replaced whole. `etag` is the gist's, so an unchanged gist answers 304 and costs
nothing. `name` is the gist's description, which Settings shows as the catalog's name.
`dirty` marks edits made here the gist lacks: a tracking save or removal of a
[local manga](../concepts/local-manga.md) changes the copy's progress file at once.
`retryAt` is when GitHub said to try again; until then no read is sent.

The read runs with every sync while GitHub is connected, a gist is chosen
([Settings](settings.md), `localCatalog.gistId`) and the device is online. When the copy
is `dirty`, the sync sends it instead: it reads the gist fresh, merges, and writes each
file that changed, both in one write. Only the catalog entries changed here (added,
edited or removed since the last read, and kept by the merge) are written, into the
gist's own text: every other entry stays as the file has it, ones anipoex can't read
included. GitHub can't refuse a write
made over a newer version, so after each one the gist's history is checked: a version
another app wrote between the read and the write is read and merged in (its entries
join this device's; one it removed without a tombstone stays), and the merge
written again, up to three times; a merge left after the third waits, dirty, for the next sync. Each such version keeps the progress of a manga its own catalog added. Only an edit on this device
makes the copy dirty: a read that differs from the gist (a manga removed elsewhere, which
the progress file can't mark) is kept here but never sent back. A change also sends itself a few seconds after the last edit, or as
the app leaves the screen; one made offline waits for the next sync. Settings shows
"changes not sent yet" while the copy is dirty. `lastSync` is
when one last landed, `error` why the last one failed (`offline`, `auth` or `other`),
cleared by the next that lands. Turning the gist off forgets all of it.

Each file carries a format `version` (catalog 2, progress 1). Only a breaking
change to a file's format bumps it; added fields don't. A file at a higher
version than anipoex knows is read as far as it parses but never written: its
changes stay on the device, and the Sync screen and one warning a session say
to update the app.

A catalog entry's `title` holds `english`, `romaji` and `native`, each only what was given
as that title, and `userPreferred`, the title to show. anipoex picks the shown title as it
reads: the one in the viewer's [title language](../concepts/viewer.md), else the first of
English, romaji and native, else `userPreferred`. So a new title language reaches every
entry with no write. It still writes `userPreferred`, for the gist's other readers, when an
entry is added or one of its titles edited. In entries added before 2026-12-24, `english` can be a copy of
the shown title in another language; they stay as stored until edited. A `userPreferred` found in
none of the three joins `synonyms` when a title is edited, so it isn't lost. A tracker's series
has `userPreferred` alone, since its site doesn't say the title's language.

A save writes the entry's `status`, `progress`, `score` (out of 100, from the viewer's
[score format](../concepts/score-format.md)), `startedAt` and `completedAt` (AniList's
`{ year, month, day }`, gone when erased) and `customLists` (a list of names), stamps
`updatedAt`, and keeps every other field, another app's included. A manga saved with no
status starts as Reading. Removing it takes away `status` and `customLists` only, so
adding it back keeps its progress, score and dates.

The progress file keys a local manga by its catalog id and a manga tracked from another
site by `<tracker>:<id>` (`mangaupdates:55808135203`). A tracker's entry is saved and
removed like a local manga's; a new one also gets `trackers: { <tracker>: "<id>" }`.
It is added from the series' detail ("Add to list"), and nothing goes into the catalog
file: what the series is comes from the device's [MangaUpdates series](mangaupdates-series.md).
A match to AniList the user confirmed when adding it is kept as `trackers.anilist`.
The merge takes the newer of the two copies of each local or tracked key; a key of a
tracker anipoex doesn't save (another app's) is kept only as the gist has it.

A removed catalog entry stays as a tombstone, `{ id, updatedAt, deletedAt }`, the fields
of a [synced](sync-meta.md) record, and its progress key goes with it. Each id merges as
synced records do: the newer of `updatedAt` and `deletedAt` wins, an entry beats a
tombstone at the same time, and a remaining tie goes to the greater entry by content,
the same from either side. A tombstone is dropped 90 days after its removal, as synced
ones are, so a device offline longer than that can bring the entry back. An entry gone
with no tombstone (how the extension removes one today) still reads as removed when
this device saw it before and it didn't change here since. A new entry's id is a random
whole number below 2^40 that no entry, tombstone or progress key holds.

A manga can move to another key: a local one to its MangaUpdates or AniList entry, a
MangaUpdates one to AniList. Its list data goes under the new key (AniList keeps its own
entry), and the old key ends as a tombstone with `movedTo`, the new key: a catalog
tombstone for a local manga, `{ updatedAt, deletedAt, movedTo }` in the progress file for
a tracker key. A moved tombstone beats a live copy of its key whatever their times, so an
edit made elsewhere before the move was seen can't bring the manga back; a save made over
the tombstone itself carries `revives` (the tombstone's `deletedAt`) and merges by time.
Progress tombstones are dropped after 90 days like catalog ones, and the lists skip them.
Each device carries its own data for the manga (see [Moved manga](moved-manga.md)) once
it reads a move.

Older readers of the same files: an anipoex build from before tracker entries keeps a
`mangaupdates:` key as the gist has it and doesn't show it, as it does with any other
app's key; the open-source media app's extension keeps such entries, fields and all,
sorted after the local ids, and doesn't show them either. A build from before moves
hides a moved row as it hides any tombstone and shows the new entry if it knows that
kind; a moved tracker key shows there in no list. It merges that key by time alone, so
after an edit to the old key made since the move, it writes its copy back on each sync;
newer builds that have read the move restore the tombstone, until it is dropped after
90 days.
