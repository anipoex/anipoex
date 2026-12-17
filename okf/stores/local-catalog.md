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
`dirty` marks changes made here the gist lacks: a tracking save or removal of a
[local manga](../concepts/local-manga.md) changes the copy's progress file at once.
`retryAt` is when GitHub said to try again; until then no read is sent.

The read runs with every sync while GitHub is connected, a gist is chosen
([Settings](settings.md), `localCatalog.gistId`) and the device is online. `lastSync` is
when one last landed, `error` why the last one failed (`offline`, `auth` or `other`),
cleared by the next that lands. Turning the gist off forgets all of it.

A save writes the entry's `status`, `progress`, `score` (out of 100, from the viewer's
[score format](../concepts/score-format.md)), `startedAt` and `completedAt` (AniList's
`{ year, month, day }`, gone when erased) and `customLists` (a list of names), stamps
`updatedAt`, and keeps every other field, another app's included. A manga saved with no
status starts as Reading. Removing it takes away `status` and `customLists` only, so
adding it back keeps its progress, score and dates.
