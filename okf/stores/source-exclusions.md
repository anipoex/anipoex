---
type: Persisted Store
title: Source exclusions
description: Which sources are dropped from each manga's list, and why.
resource: ../../apps/expo/src/features/manga/state/exclusions.ts
tags: [sources, exclusions, persistence]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-20T00:00:00Z }
---

Key `source-exclusions`: `{ [key]: { [sourceId]: { reason, updatedAt, deletedAt? } } }`.
Times are epoch ms; a record with `deletedAt` is a removed exclusion, kept so the removal
can sync.

It is the same layout as the plugin's `exclusions` map and its gist file
`seanime-msu-exclusions.json`, keyed by the app's source ids (not seanime's).

Records of an uninstalled source stay and apply again if it's reinstalled. Survives
sign-out and [syncs](sync-meta.md), except an exclusion for errors, which stays on its device.

Meaning: [source exclusion](../concepts/source-exclusion.md).

`key` is the [manga key](../concepts/manga-key.md): an AniList manga's is its id, so
records stored before keys read unchanged.
