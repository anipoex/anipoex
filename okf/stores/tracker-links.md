---
type: Persisted Store
title: Tracker links
description: For each AniList manga, the series the user linked on other tracking sites.
resource: ../../apps/expo/src/features/trackers/state/tracker-links.ts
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

# Linking

The user picks the series from a MangaUpdates search, where the one linked now is marked. If the manga and the series both have
list data and it isn't the same, they choose which to keep: MangaUpdates' values are saved to
AniList or the catalog before the link is made, or this manga's are
[sent](mangaupdates-sends.md), a lower chapter too. A missing score never erases the other
side's. It can't be linked while a change still waits for AniList. Unlinking asks
first and changes neither list, unless the user also picks to remove the series from
MangaUpdates: that goes out as a [removal](mangaupdates-sends.md) after the unlink. Linking
first sends a removal still waiting for that manga or series, or refuses until it can.

In the native apps the key is `<manga>/<site>` in the same synced table, and only AniList
manga can be linked. A change AniList refuses while the values of MangaUpdates are being kept
leaves nothing linked.
