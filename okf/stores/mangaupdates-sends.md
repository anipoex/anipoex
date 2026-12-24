---
type: Persisted Store
title: MangaUpdates sends
description: Saves waiting to be sent to the user's MangaUpdates list, and when and how each goes out.
resource: ../../src/features/trackers/mangaupdates/state/sends.ts
tags: [persistence, mangaupdates, tracker, offline]
generated: { by: claude-code/claude-opus-5-6, at: 2026-12-23T00:00:00Z }
---

Key `mangaupdates-sends`: `{ [key]: { at, series, lower?, score?, remove?, added?, error? } }`,
one record per manga, on this device only. AniList or the
[local catalog](local-catalog.md) holds the entry; MangaUpdates only receives it, and a
change made there never comes back.

# What is queued

A save of a manga [linked](tracker-links.md) to a series, made on a device with a MangaUpdates
[account](mangaupdates-account.md), once it has landed: AniList answered it, or the device's
catalog copy changed. Only the status, progress and score count. A change another device's
sync brings queues nothing.

The record says what changed, not the values, which are read when it is sent:

- `lower`: the user lowered the progress by hand or with Undo. Without it, a send never lowers
  the chapter on MangaUpdates.
- `score`: the score changed. Without it, the rating isn't sent.
- `remove`: the manga left the user's list, or was deleted. The series leaves the MangaUpdates
  list and its rating stays. One still `added` is only forgotten: nothing was sent.
- `added`: it was new to the user's list. If MangaUpdates already has the series with another
  list or chapter, nothing is written and the record waits for the user to pick a side.

# When it is sent

About 5 seconds after the last save, as the app leaves the screen, at launch, on return, on
reconnect and after signing in; one at a time, reading the
[MangaUpdates entry](../operations/mangaupdates-list.md) first. A manga with a change still
[waiting for AniList](pending-progress.md) waits for that one.

- **No connection, MangaUpdates busy or failing**: it stays, tried again after a minute.
- **A `401`**: the token is forgotten, and everything waits for a new sign-in.
- **Any other refusal**: `error` keeps the reason and it waits for Retry or the next save.

Signing out of MangaUpdates or AniList empties it, and so does signing in as someone else. A move takes the record to the new key.
