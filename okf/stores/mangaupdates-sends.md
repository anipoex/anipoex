---
type: Persisted Store
title: MangaUpdates sends
description: Saves waiting to be sent to the user's MangaUpdates list, and when and how each goes out.
resource: ../../apps/expo/src/features/trackers/state/sends.ts
tags: [persistence, mangaupdates, tracker, offline]
generated: { by: claude-code/claude-opus-5-6, at: 2026-12-23T00:00:00Z }
---

Key `mangaupdates-sends`: `{ [key]: { at, series, lower?, score?, remove?, added?, title?,
error? } }`, one record per manga, on this device only. AniList or the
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
- `remove`: the manga left the user's list, was deleted, or was unlinked with "Also remove".
  The series leaves the MangaUpdates list and its rating stays. One still `added` is only
  forgotten, as nothing was sent, but "Also remove" takes it off all the same.
  A deleted manga leaves its `title`, for its row in Activity.
- `added`: it was new to the user's list. If MangaUpdates already has the series with another
  list or chapter, nothing is written and the record waits for the user to pick a side.

# When it is sent

About 5 seconds after the last save, as the app leaves the screen, at launch, on return, on
reconnect and after signing in; one at a time, reading the
[MangaUpdates entry](../operations/mangaupdates-list.md) first. A manga with a change still
[waiting for AniList](pending-progress.md) waits for that one, and goes out about 5 seconds after
AniList has it.

- **No connection, MangaUpdates busy or failing**: it stays, tried again after a minute.
- **A `401`**: the token is forgotten, and everything waits for a new sign-in.
- **Any other refusal**: `error` keeps the reason and it waits for Retry or the next save.

"Send now" also sends a change made elsewhere, but never lowers the chapter there, since this
device's copy may be old; a manga with no score leaves the rating there alone.

# What the user sees

- **The tracking sheet's MangaUpdates row**, for a linked manga, or a listed one on a
  signed-in device: Not linked, Linked, Waiting to send, Sending… while its request is out or from
  the tap on Send now, Sent with how long ago, Not sent with
  the reason, Sign in again, or Not signed in on this device. An `added` one that differs is
  settled there, choosing which side to keep. A browser only shows the link. Red is a save that
  failed or a session that ended; one that differs is amber, waiting for the user.
- **The detail's tracking card** shows the logo of each site the manga is tracked on, AniList's
  first (a local manga shows a device icon instead). An amber arrow marks one waiting to send or
  that differs, a red cross one that failed or whose session ended, and a faded logo has no
  account on this device. AniList's mark comes from its [own queue](pending-progress.md).
- **Activity (To send)** lists each record beside [AniList's changes](pending-progress.md);
  Retry and Discard act on that site alone. Discarding an `added` one keeps it
  so: the next save asks again and a removal leaves MangaUpdates alone. With no session, all of
  them are under "Not sent".
- **Badges** count one that can't go out, never one waiting its few seconds.
- **Removing or deleting a manga** says it leaves the MangaUpdates list too, its rating staying.

Key `mangaupdates-sent`: `{ [key]: ms }`, when each manga's last save landed, for that row; 0
marks a discarded `added` one. A new link and an unlink drop it, with any save
still waiting, and so does a removal, except the 0.

Signing out of MangaUpdates or AniList empties both, and so does signing in as
someone else. A move takes both records to the new key, except a removal of a series
the new key isn't linked to, which waits under the old one.

A removal is dropped, not sent, when this device has its manga in a list again by then, still
linked to that series, or when another manga linked to it is saved: that save then replaces what
the site holds, as adding the same manga back does.

# In the native apps

The same records under the same rules, with the AniList manga id as the key and `at` always
later than the record it replaces. Manga kept in the [local catalog](local-catalog.md) aren't
there yet, so only AniList's answers queue a send.
