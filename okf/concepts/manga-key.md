---
type: Domain Concept
title: Manga key
description: The one name of a manga across every per-manga store, route and save, the bare AniList id for AniList manga and source:id for any other.
resource: ../../apps/expo/src/features/manga/utils/manga-key.ts
tags: [manga, identity, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-16T00:00:00Z }
---

A **manga key** names one manga wherever it lives, so every per-manga store
(positions, picks, probes, exclusions, offsets, stored chapter lists) and every
manga route uses the same string.

- **AniList manga**: the bare AniList id as a string (`123`). Stores kept their
  records under that string before keys existed, so those records read unchanged.
- **Any other manga**: its source, a colon, then its id there (`local:abc`). The
  source is one of the places a record can live other than AniList; the id has no
  separators, so it can also name a folder.
- **Never a bare number elsewhere**: only an AniList key is all digits, and a
  number is never taken as anything but an AniList id.
- **Untrusted input** (a stored key, a link, a route param) goes through one
  checked parser before use; a key it refuses names no manga.

Only an AniList key reaches AniList: a query, prequels and sequels, or the cached
list progress. Any other manga has none of those, so a sync never drops its
[reading position](../stores/reading-positions.md) for being read, and it has no
prequels or sequel notices. Lists that only hold AniList entries (pending
progress, the offline queue, planning adds) still keep AniList ids.
