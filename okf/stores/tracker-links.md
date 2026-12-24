---
type: Persisted Store
title: Tracker links
description: For each AniList manga, the series the user linked on other tracking sites.
resource: ../../src/features/trackers/state/tracker-links.ts
tags: [persistence, sync, tracker, mangaupdates]
generated: { by: claude-code/claude-opus-5-6, at: 2026-12-23T00:00:00Z }
---

Key `tracker-links`: `{ [key]: { [site]: "<series id>" } }`, only for AniList
[manga keys](../concepts/manga-key.md). [Synced](sync-meta.md), one record per manga and
site, so links made on two devices merge and an unlink travels. Survives sign-out.

A manga kept in the [local catalog](local-catalog.md) has its link in `trackers` on its
catalog row, so linking never stamps its progress; a match confirmed when it was added sits
in its progress entry's `trackers` and is read first. A manga tracked from a site is linked
to it by its own key. `linkOf` reads all three.

Moving a manga to AniList links the AniList entry to the MangaUpdates series the old one
had, unless it has a link already.
