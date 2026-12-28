---
type: Persisted Store
title: Copy for the native app
description: The file the Expo and desktop apps leave with the user's data, for the native app that replaces them.
resource: ../../apps/expo/src/state/native-export/
tags: [migration, native, persistence]
generated: { by: claude-code, at: 2026-12-28T00:00:00Z }
---

`native-export.json`: `{ version: 1, writtenAt, tables }`, where `tables` holds each store
as it is persisted, by its key (`settings`, `source-matches`…), and leaves out one never
written. On phones the native app has the same app id and takes over the data folder, so it
finds the file there: the documents folder on iOS, the files folder on Android. On desktop
it reads it from the old app's own folder, `Application Support/Anipoex` or
`%APPDATA%\Anipoex`.

- **What goes in**: every store that can't be fetched again, synced or not, changes
  waiting to be sent included.
- **What stays out**: tokens, since the file is readable (on phones they stay in the
  Keychain / Keystore, where the native app reads them; on desktop the user signs in
  again), and what AniList, MangaUpdates or a source answers again: the
  [Apollo cache](apollo-cache.md), [source chapters](source-chapters.md), the viewer,
  [reading stats](reading-stats.md), [Home fetched](home-fetched.md) and
  [MangaUpdates series](mangaupdates-series.md). Downloaded chapters and installed
  extensions are files of their own and stay where they are.
- **When**: each time the app leaves the screen, and on desktop every 10 seconds too, if a
  store changed since. A change sent after that ([pending entries](pending-progress.md),
  [MangaUpdates sends](mangaupdates-sends.md)) is still in the copy as waiting. Quitting
  the desktop app can miss the last 10 seconds.
- **Cut short**: it is written to `native-export.next.json` and moved over the last one.
  When only that one is there, it is the copy.
- **Reading it**: no file means a new user. A file that is cut, or of a newer version,
  means data was there: the native app says so and never starts from scratch in silence.
  It doesn't delete the file after reading it.

A plain browser writes none: no app replaces it.
