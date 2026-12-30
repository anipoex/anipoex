---
type: Persisted Store
title: Source pins
description: Which exclusions or inclusions the user decided by hand.
resource: ../../apps/expo/src/features/manga/state/exclusions.ts
tags: [sources, exclusions, persistence]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-20T00:00:00Z }
---

Key `source-pins`: `{ [key]: { [sourceId]: { updatedAt, deletedAt? } } }`. A live record
means the user chose to exclude or include that source by hand, so a scan never excludes it
by itself. Mirrors the plugin's `pins` map and its gist file `seanime-msu-pins.json`. Survives sign-out and [syncs](sync-meta.md).

The native apps keep the same records in one JSON file, read as the
[exclusions](source-exclusions.md) are.

Meaning: [source exclusion](../concepts/source-exclusion.md).

`key` is the [manga key](../concepts/manga-key.md): an AniList manga's is its id, so
records stored before keys read unchanged.
